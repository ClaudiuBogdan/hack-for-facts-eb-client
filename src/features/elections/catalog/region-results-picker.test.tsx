import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { contest } from '../test/catalog-fixtures'

const { fetchPlaces } = vi.hoisted(() => ({ fetchPlaces: vi.fn() }))
vi.mock('../api/elections-catalog-api', () => ({ fetchElectionScopePlaces: fetchPlaces }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ search, children }: { search: { loc?: string }; children: ReactNode }) => (
    <a href={search.loc ? '?loc=' + encodeURIComponent(search.loc) : '?'}>{children}</a>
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
const { RegionResultsPicker } = await import('./region-results-picker')

const NATIONAL = contest({
  jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null },
})

beforeEach(() => {
  auth.value = auth.signedIn
  fetchPlaces.mockReset()
})

describe('contest result area selection', () => {
  it('reads only on open and links the matched historical place to its own result', async () => {
    const historical = {
      placeKey: 'uat:95499',
      placeType: 'uat',
      sirutaCode: '95499',
      countyCode: 'IS',
      name: 'TARGU FRUMOS',
      countyName: 'IAȘI',
    }
    fetchPlaces.mockImplementation(async (_contest, _type, page, search) => ({
      items: search === 'Ion Neculce' ? [{ place: historical }] : [],
      page,
      pageSize: 20,
      total: search === 'Ion Neculce' ? 1 : 0,
      hasMore: false,
    }))
    render(<RegionResultsPicker contest={NATIONAL} />, { queryClient: createTestQueryClient() })
    expect(fetchPlaces).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Alege zona' }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'uat' } })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Ion Neculce' } })
    fireEvent.click(screen.getByRole('button', { name: 'Caută' }))
    const link = await screen.findByRole('link', { name: /TARGU FRUMOS/u })
    expect(link).toHaveAttribute('href', '?loc=uat%3A95499')
    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledWith(NATIONAL, 'uat', 1, 'Ion Neculce', expect.any(AbortSignal)))
  })
})

/** The live example: the 2025 presidential first round publishes 42 counties, 20 a page. */
const COUNTY_COUNT = 42
const county = (index: number) => ({
  placeKey: `county:C${index}`,
  placeType: 'county',
  sirutaCode: null,
  countyCode: `C${index}`,
  name: `JUDEȚUL ${index}`,
  countyName: `JUDEȚUL ${index}`,
})

/** Serves the directory a page at a time, as the API does, for whatever area and search are asked. */
function serveCounties() {
  fetchPlaces.mockImplementation(async (_contest, _type, page: number) => {
    const start = (page - 1) * 20
    const items = Array.from({ length: Math.max(0, Math.min(20, COUNTY_COUNT - start)) }, (_, index) => ({ place: county(start + index) }))
    return { items, page, pageSize: 20, total: COUNTY_COUNT, hasMore: start + 20 < COUNTY_COUNT }
  })
}

/** A county's link in the directory, by its name (its code follows in the same link). */
const countyLink = (index: number) => ({ name: new RegExp(`JUDEȚUL ${index}(?!\\d)`, 'u') })
const refusal = () => Object.assign(new Error('refused'), { code: 'AUTH_REQUIRED' })
const pagesRead = () => fetchPlaces.mock.calls.map((call) => call[2] as number)
const zones = () => screen.findByRole('list', { name: 'Zone cu rezultate' })

function openDirectory() {
  const view = render(<RegionResultsPicker contest={NATIONAL} />, { queryClient: createTestQueryClient() })
  fireEvent.click(screen.getByRole('button', { name: 'Alege zona' }))
  return view
}

describe('the area directory past its first page', () => {
  it('shows a visitor who is not signed in the public first page and the sign-in control, never reading page 2', async () => {
    auth.value = auth.anonymous
    serveCounties()
    openDirectory()

    expect(within(await zones()).getAllByRole('link')).toHaveLength(20)
    expect(screen.getByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Paginare' })).not.toBeInTheDocument()
    expect(pagesRead()).toEqual([1])
  })

  it('holds the pager on the first page while the visitor is not known yet', async () => {
    auth.value = auth.pending
    serveCounties()
    openDirectory()

    await zones()
    expect(screen.getByRole('button', { name: 'Pagina următoare' })).toBeDisabled()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
    expect(pagesRead()).toEqual([1])
  })

  it('lets a signed-in visitor page on, carrying the chosen area and search to the next page', async () => {
    serveCounties()
    openDirectory()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'uat' } })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Iași' } })
    fireEvent.click(screen.getByRole('button', { name: 'Caută' }))
    await screen.findByRole('link', countyLink(0))

    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))

    expect(await screen.findByRole('link', countyLink(20))).toHaveAttribute('href', '?loc=county%3AC20')
    expect(fetchPlaces).toHaveBeenLastCalledWith(NATIONAL, 'uat', 2, 'Iași', expect.any(AbortSignal))
    expect(screen.getByRole('button', { name: 'Pagina 2' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('keeps the public first page and offers to sign in again, not a retry, when the API refuses a later page', async () => {
    serveCounties()
    const firstPage = fetchPlaces.getMockImplementation()
    fetchPlaces.mockImplementation(async (...args: unknown[]) => (args[2] === 1 ? firstPage?.(...args) : Promise.reject(refusal())))
    openDirectory()
    await screen.findByRole('link', countyLink(0))

    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))

    expect(await screen.findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
    expect(within(await zones()).getAllByRole('link')).toHaveLength(20)
    expect(screen.getByRole('link', countyLink(0))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Încearcă din nou' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(pagesRead()).toEqual([1, 2])
  })

  it('still answers a failed read with its retry', async () => {
    fetchPlaces.mockRejectedValue(new Error('unavailable'))
    openDirectory()

    expect(await screen.findByText('Zonele nu s-au încărcat.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    expect(screen.queryByTestId('sign-in-to-see-more')).not.toBeInTheDocument()
  })

  it('never shows one visitor’s later page to another: the page is read again for the new identity', async () => {
    serveCounties()
    const view = openDirectory()
    await screen.findByRole('link', countyLink(0))
    fireEvent.click(screen.getByRole('button', { name: 'Pagina următoare' }))
    await screen.findByRole('link', countyLink(20))
    expect(pagesRead()).toEqual([1, 2])

    auth.value = auth.otherUser
    view.rerender(<RegionResultsPicker contest={NATIONAL} />)

    await waitFor(() => expect(pagesRead()).toEqual([1, 2, 2]))
    expect(await screen.findByRole('link', countyLink(20))).toBeInTheDocument()
  })
})
