import type { MouseEvent, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { contest } from '../../test/catalog-fixtures'

const { fetchPlaces } = vi.hoisted(() => ({ fetchPlaces: vi.fn() }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock('../../api/elections-catalog-api', () => ({ fetchElectionScopePlaces: fetchPlaces }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ search, children, onClick }: { search: { loc?: string }; children: ReactNode; onClick?: (event: MouseEvent) => void }) => (
    <a href={search.loc ? '?loc=' + encodeURIComponent(search.loc) : '?'} onClick={onClick}>{children}</a>
  ),
}))
// The paging gate reads the visitor (owner, 1 December 2026: an anonymous visitor reads the first page only). The sign-in
// control's own button reads the auth context, which no test mounts: it renders its child as it is.
const auth = vi.hoisted(() => {
  const signedIn = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user_1' }, signOut: async () => {} }
  return {
    signedIn,
    otherUser: { ...signedIn, user: { id: 'user_2' } },
    anonymous: { ...signedIn, isSignedIn: false, user: null },
    pending: { ...signedIn, isLoaded: false, isSignedIn: false, user: null },
    value: signedIn as Record<string, unknown>,
  }
})
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))
const { PlaceResultSearch } = await import('./place-result-search')

/** An election no map draws: its places are known only once they are read. */
const NATIONAL = contest({
  occurrenceKey: 'ro:presidential:1996:1996-11-03',
  office: 'president',
  jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null },
})

const COUNTY = contest({
  office: 'chamber',
  jurisdiction: { placeKey: 'county:IS', placeType: 'county', sirutaCode: null, countyCode: 'IS', name: 'IAȘI', countyName: 'IAȘI' },
})

beforeEach(() => {
  auth.value = auth.signedIn
  fetchPlaces.mockReset()
  navigate.mockReset()
})

const none = { items: [], page: 1, pageSize: 20, total: 0, hasMore: false }
const countyPlace = (code: string, name: string) => ({ place: { placeKey: `county:${code}`, placeType: 'county', sirutaCode: null, countyCode: code, name, countyName: name } })
const abroad = { place: { placeKey: 'diaspora', placeType: 'diaspora', sirutaCode: null, countyCode: null, name: null, countyName: null } }

describe('another place’s result', () => {
  it.each(['general_council', 'general_mayor', 'referendum:q1'])('links a sector of the capital’s %s', async (office) => {
    const city = contest({
      office, contestKey: `ro:local:2024:2024-06-09:${office}:uat:179132`,
      jurisdiction: { placeKey: 'uat:179132', placeType: 'uat', sirutaCode: '179132', countyCode: 'B', name: 'București', countyName: 'București' },
    })
    const place = { ...city.jurisdiction, placeKey: 'uat:179169', sirutaCode: '179169', name: 'Sectorul 3' }
    fetchPlaces.mockResolvedValue({ ...none, items: [{ place }], total: 1 })
    render(<PlaceResultSearch contest={city} />, { queryClient: createTestQueryClient() })
    searchFor('Sectorul 3')
    expect(await screen.findByRole('link', { name: /Sectorul 3/u })).toHaveAttribute('href', '?loc=uat%3A179169')
    expect(fetchPlaces).toHaveBeenCalledWith(city, 'uat', 1, 'Sectorul 3', expect.any(AbortSignal))
  })

  it('draws nothing for a national contest the source has no places for', async () => {
    fetchPlaces.mockResolvedValue(none)
    render(<PlaceResultSearch contest={NATIONAL} />, { queryClient: createTestQueryClient() })
    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('keeps the strip’s place while the counties of a mapped election are read', async () => {
    fetchPlaces.mockReturnValue(new Promise(() => undefined))
    render(<PlaceResultSearch contest={{ ...NATIONAL, occurrenceKey: 'ro:presidential:2025:2025-05-18', office: 'president' }} />, { queryClient: createTestQueryClient() })
    expect(screen.getByRole('combobox', { name: 'Județ' })).toBeDisabled()
    expect(screen.getByRole('searchbox', { name: 'Localitate' })).toBeInTheDocument()
  })

  it('stays when the counties cannot be read, and reads them again', async () => {
    fetchPlaces.mockRejectedValueOnce(new Error('upstream down')).mockResolvedValueOnce(none).mockResolvedValue({ ...none, items: [countyPlace('IS', 'IAȘI')], total: 1 })
    render(<PlaceResultSearch contest={NATIONAL} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByRole('alert')).toHaveTextContent('Lista județelor nu s-a încărcat.')
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByRole('option', { name: 'Iași' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('draws nothing for a locality’s own contest, and reads nothing', () => {
    render(<PlaceResultSearch contest={contest()} />, { queryClient: createTestQueryClient() })
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(fetchPlaces).not.toHaveBeenCalled()
  })

  it('opens a county from the list, by its reader’s name, and the votes from abroad only where they are served', async () => {
    fetchPlaces.mockImplementation(async (_contest, type) => (type === 'county' ? { ...none, items: [countyPlace('IS', 'IAȘI'), countyPlace('AB', 'ALBA')], total: 2 } : type === 'diaspora' ? { ...none, items: [abroad], total: 1 } : none))
    render(<PlaceResultSearch contest={NATIONAL} />, { queryClient: createTestQueryClient() })
    const counties = await screen.findByRole('combobox', { name: 'Județ' })
    expect(within(counties).getAllByRole('option').map((option) => option.textContent)).toEqual(['Alege un județ', 'Alba', 'Iași'])
    fireEvent.change(counties, { target: { value: 'county:IS' } })
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ params: { contestKey: NATIONAL.contestKey }, search: { loc: 'county:IS' } }))
    expect(screen.getByRole('link', { name: 'Străinătate' })).toHaveAttribute('href', '?loc=diaspora')
  })

  it('searches the localities of a county’s contest, and offers no county list there', async () => {
    fetchPlaces.mockResolvedValue({ ...none, items: [{ place: { placeKey: 'uat:95499', placeType: 'uat', sirutaCode: '95499', countyCode: 'IS', name: 'TÂRGU FRUMOS', countyName: 'IAȘI' } }], total: 1 })
    render(<PlaceResultSearch contest={COUNTY} />, { queryClient: createTestQueryClient() })
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(fetchPlaces).not.toHaveBeenCalled()
    searchFor('Frumos')
    expect(await screen.findByRole('link', { name: /Târgu Frumos/u })).toHaveAttribute('href', '?loc=uat%3A95499')
    expect(fetchPlaces).toHaveBeenCalledWith(COUNTY, 'uat', 1, 'Frumos', expect.any(AbortSignal))
  })

  it('gives the focus back to the field when a locality is chosen, and keeps the list for one opened in another tab', async () => {
    fetchPlaces.mockResolvedValue({ ...none, items: [{ place: locality(1) }], total: 1 })
    render(<PlaceResultSearch contest={COUNTY} />, { queryClient: createTestQueryClient() })
    searchFor('comuna')
    const link = await screen.findByRole('link', placeLink(1))
    fireEvent.click(link, { ctrlKey: true })
    expect(screen.getByRole('link', placeLink(1))).toBeInTheDocument()
    fireEvent.click(link)
    expect(screen.queryByRole('link', placeLink(1))).not.toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Localitate' })).toHaveFocus()
  })

  it('names what could not be read, and searches no localities where the election has none', async () => {
    fetchPlaces.mockImplementation(async (_contest, type) => {
      if (type === 'diaspora') throw new Error('upstream down')
      return none
    })
    render(<PlaceResultSearch contest={NATIONAL} />, { queryClient: createTestQueryClient() })
    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut afla dacă sunt voturi din străinătate.')
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('says when no locality matches', async () => {
    fetchPlaces.mockResolvedValue(none)
    render(<PlaceResultSearch contest={COUNTY} />, { queryClient: createTestQueryClient() })
    searchFor('zzz')
    expect(await screen.findByText('Nicio localitate cu rezultate nu se potrivește.')).toBeInTheDocument()
  })

  it('keeps the way back to the whole contest beside a chosen place, one without figures included', () => {
    render(<PlaceResultSearch contest={COUNTY} scopeKey="uat:95499" />, { queryClient: createTestQueryClient() })
    expect(screen.getByRole('link', { name: 'Rezultatul întregului scrutin' })).toHaveAttribute('href', '?')
  })
})

function searchFor(text: string) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Localitate' }), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Caută' }))
}

/** A county with 42 localities, 20 a page. */
const PLACE_COUNT = 42
const locality = (index: number) => ({
  placeKey: `uat:${1000 + index}`,
  placeType: 'uat',
  sirutaCode: String(1000 + index),
  countyCode: 'IS',
  name: `COMUNA ${index}`,
  countyName: 'IAȘI',
})

/** Serves the directory a page at a time, as the API does, for whatever area and search are asked. */
function servePlaces() {
  fetchPlaces.mockImplementation(async (_contest, _type, page: number) => {
    const start = (page - 1) * 20
    const items = Array.from({ length: Math.max(0, Math.min(20, PLACE_COUNT - start)) }, (_, index) => ({ place: locality(start + index) }))
    return { items, page, pageSize: 20, total: PLACE_COUNT, hasMore: start + 20 < PLACE_COUNT }
  })
}

/** A locality's link in the list, by its name (its code follows in the same link). */
const placeLink = (index: number) => ({ name: new RegExp(`Comuna ${index}(?!\\d)`, 'u') })
const refusal = () => Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' })
const pagesRead = () => fetchPlaces.mock.calls.map((call) => call[2] as number)
const zones = () => screen.findByRole('list', { name: 'Localități cu rezultate' })

function openDirectory() {
  const view = render(<PlaceResultSearch contest={COUNTY} />, { queryClient: createTestQueryClient() })
  searchFor('comuna')
  return view
}

describe('the area directory past its first page', () => {
  it('shows a visitor who is not signed in the public first page and the sign-in control, never reading page 2', async () => {
    auth.value = auth.anonymous
    servePlaces()
    openDirectory()

    expect(within(await zones()).getAllByRole('link')).toHaveLength(20)
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()
    expect(pagesRead()).toEqual([1])
  })

  it('holds the pager on the first page while the visitor is not known yet', async () => {
    auth.value = auth.pending
    servePlaces()
    openDirectory()

    await zones()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
    expect(pagesRead()).toEqual([1])
  })

  it('lets a signed-in visitor page on, carrying the search to the next page', async () => {
    servePlaces()
    openDirectory()
    searchFor('Iași')
    await screen.findByRole('link', placeLink(0))

    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))

    expect(await screen.findByRole('link', placeLink(20))).toHaveAttribute('href', '?loc=uat%3A1020')
    expect(fetchPlaces).toHaveBeenLastCalledWith(COUNTY, 'uat', 2, 'Iași', expect.any(AbortSignal))
    expect(screen.getByRole('button', { name: 'Pagina 2' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('keeps the public first page and offers to sign in again, not a retry, when the API refuses a later page', async () => {
    servePlaces()
    const firstPage = fetchPlaces.getMockImplementation()
    fetchPlaces.mockImplementation(async (...args: unknown[]) => (args[2] === 1 ? firstPage?.(...args) : Promise.reject(refusal())))
    openDirectory()
    await screen.findByRole('link', placeLink(0))

    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(within(await zones()).getAllByRole('link')).toHaveLength(20)
    expect(screen.getByRole('link', placeLink(0))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(pagesRead()).toEqual([1, 2])
  })

  it('still answers a failed read with its retry', async () => {
    fetchPlaces.mockRejectedValue(new Error('unavailable'))
    openDirectory()

    expect(await screen.findByText('Localitățile nu s-au încărcat.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('never shows one visitor’s later page to another: the page is read again for the new identity', async () => {
    servePlaces()
    const view = openDirectory()
    await screen.findByRole('link', placeLink(0))
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    await screen.findByRole('link', placeLink(20))
    expect(pagesRead()).toEqual([1, 2])

    auth.value = auth.otherUser
    view.rerender(<PlaceResultSearch contest={COUNTY} />)

    await waitFor(() => expect(pagesRead()).toEqual([1, 2, 2]))
    expect(await screen.findByRole('link', placeLink(20))).toBeInTheDocument()
  })
})
