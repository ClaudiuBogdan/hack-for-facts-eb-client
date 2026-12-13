import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { ParliamentSpeechSchema, ParliamentStenogramSessionSchema, type ParliamentSpeechesSearch } from '@/schemas/parliament'
import { PARLIAMENT_UNDER_BAR_TOP_CLASS } from '../lib/parliament-bar'

/** The address the page is on: what a link's or a control's search function is applied to. */
let currentSearch: Record<string, unknown> = {}
const navigate = vi.fn()

function resolveSearch(search: unknown): Record<string, unknown> {
  return typeof search === 'function' ? (search as (previous: Record<string, unknown>) => Record<string, unknown>)(currentSearch) : ((search ?? {}) as Record<string, unknown>)
}

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    params,
    search,
    className,
    ...rest
  }: { children: ReactNode; to: string; params?: Record<string, string>; search?: unknown; className?: string } & Record<string, unknown>) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const query = new URLSearchParams(
      Object.entries(resolveSearch(search)).reduce<Record<string, string>>((acc, [key, value]) => {
        if (value !== undefined) acc[key] = String(value)
        return acc
      }, {}),
    ).toString()
    return (
      <a
        href={query ? `${path}?${query}` : path}
        className={className}
        aria-current={rest['aria-current'] as 'page' | undefined}
        aria-label={rest['aria-label'] as string | undefined}
      >
        {children}
      </a>
    )
  },
}))

// The paging gate reads the visitor (owner, 1 December 2026: an anonymous visitor reads the first page only).
const auth = vi.hoisted(() => {
  const signedIn = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user_1' }, signOut: async () => {} }
  return { signedIn, anonymous: { ...signedIn, isSignedIn: false, user: null }, value: signedIn as Record<string, unknown> }
})
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

const useStenogrameSittings = vi.fn()
const useStenogrameSpeeches = vi.fn()
const useStenogramePerson = vi.fn()
const useParliamentSpeechActivity = vi.fn()

vi.mock('../hooks/use-stenograme-lists', () => ({
  useStenogrameSittings: (...args: unknown[]) => useStenogrameSittings(...args) as unknown,
  useStenogrameSpeeches: (...args: unknown[]) => useStenogrameSpeeches(...args) as unknown,
  useStenogramePerson: (...args: unknown[]) => useStenogramePerson(...args) as unknown,
  useStenogrameSpeakerSearch: () => ({ data: undefined, isLoading: false, isError: false, isPlaceholderData: false, refetch: vi.fn() }),
}))
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentSpeechActivity: (...args: unknown[]) => useParliamentSpeechActivity(...args) as unknown,
  useParliamentMember: () => ({ data: { firstName: 'Ana', lastName: 'Exemplu' } }),
}))

const { ParliamentStenogramePage } = await import('./parliament-stenograme-page')

const idle = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
}

function session(overrides: Record<string, unknown> = {}) {
  return ParliamentStenogramSessionSchema.parse({
    sessionKey: 'cdep:1',
    chamber: 'camera_deputatilor',
    sessionDate: '2026-11-25',
    sessionDateSource: 'stenogram_title',
    sourceSystem: 'cdep_stenogram',
    availability: 'COMPLETE',
    sourceUrl: 'https://www.cdep.ro/x',
    sourceUrlKind: 'exact',
    startTimeText: '8.32',
    endTimeText: '12.11',
    segmentCount: 10,
    speechCount: 122,
    speakerCount: 48,
    alternateCaptureKeys: [],
    ...overrides,
  })
}

function sittingsAnswer(sessions = [session()], extra: Record<string, unknown> = {}) {
  return { ...idle, data: { pages: [{ sessions, total: sessions.length, totalEstimated: false, hasNextPage: false, endCursor: null, ...extra }] } }
}

function speech(overrides: Record<string, unknown> = {}) {
  return ParliamentSpeechSchema.parse({
    speechKey: 'canon:cdep:9094#00001',
    spokenAt: '2026-11-25',
    summary: 'Dezbatere despre bugetul educației.',
    chamber: 'camera_deputatilor',
    sourceUrl: 'https://www.cdep.ro/steno',
    sourceUrlKind: 'exact',
    isCanonical: true,
    sessionKey: 'cdep:9094',
    position: 1,
    speakerName: 'Ana Exemplu',
    speaker: { mandateKey: '2:2024:1', fullName: 'Ana Exemplu', groupName: 'PNL' },
    ...overrides,
  })
}

function speechesAnswer(speeches = [speech()], extra: Record<string, unknown> = {}) {
  return { ...idle, data: { pages: [{ speeches, total: speeches.length, totalEstimated: false, searchDepth: null, hasNextPage: false, endCursor: null, ...extra }] } }
}

beforeEach(() => {
  auth.value = auth.signedIn
  currentSearch = {}
  navigate.mockClear()
  useStenogrameSittings.mockReset().mockReturnValue(sittingsAnswer())
  useStenogrameSpeeches.mockReset().mockReturnValue(speechesAnswer())
  useStenogramePerson.mockReset().mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })
  useParliamentSpeechActivity.mockReset().mockReturnValue({ data: { year: 2026, days: [], availableYears: [2026, 2025], searchDepth: null }, isLoading: false, isError: false })
})

afterEach(() => {
  vi.restoreAllMocks()
})

function renderPage(search: ParliamentSpeechesSearch = {}) {
  currentSearch = { ...search }
  return render(<ParliamentStenogramePage search={search} />)
}

/** The address the page last wrote (the kit's hook: replace, keep scroll, keep every other key). */
function lastWrittenSearch(): Record<string, unknown> {
  const call = navigate.mock.calls[navigate.mock.calls.length - 1]?.[0] as { search: unknown; replace?: boolean } | undefined
  expect(call?.replace).toBe(true)
  return resolveSearch(call?.search)
}

describe('the sittings journal (design B)', () => {
  it('opens on the sittings with no key in the address, and writes none', () => {
    renderPage()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
    // Thirty a page is the read's own size; the page asks for the whole history, newest first.
    expect(useStenogrameSittings).toHaveBeenCalledWith(undefined, undefined, true)
  })

  it('is a table whose column heads name the assemblies, with neutral marks', () => {
    const { container } = renderPage()
    const heads = screen.getAllByRole('columnheader').map((cell) => cell.textContent)
    expect(heads).toEqual(['Ziua', 'Camera Deputaților', 'Senat', 'Camerele reunite'])
    expect(screen.getByRole('rowheader', { name: /25/ })).toBeInTheDocument()
    // Green and red mean only how a vote went: no chamber colour anywhere on the page.
    expect(container.innerHTML).not.toMatch(/parliament-(commons|senate)/u)
  })

  it("draws only the chosen chamber's column", () => {
    renderPage({ camera: 'senat' })
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Ziua', 'Senat'])
  })

  it("puts a day once, with each sitting in its assembly's column, opening the reader", () => {
    useStenogrameSittings.mockReturnValue(
      sittingsAnswer([
        session({ sessionKey: 'cdep:9094' }),
        session({ sessionKey: 'senat:s:1', chamber: 'senat', sourceSystem: 'senat_stenogram', sourceUrlKind: 'lossy_root', startTimeText: '10.00', endTimeText: '13.00' }),
      ]),
    )
    renderPage()
    const rows = screen.getAllByRole('row').filter((row) => within(row).queryByRole('rowheader'))
    expect(rows).toHaveLength(1)
    const cells = within(rows[0]!).getAllByRole('cell')
    expect(cells[0]).toHaveTextContent('8.32 – 12.11')
    expect(cells[1]).toHaveTextContent('10.00 – 13.00')
    expect(cells[2]).toBeEmptyDOMElement()
    expect(within(cells[0]!).getByRole('link', { name: /8\.32/ })).toHaveAttribute('href', '/parlament/stenograme/sedinte/cdep:9094')
    expect(within(cells[1]!).getByRole('link', { name: /deschide lista|ședința la sursă/i })).toHaveAttribute('target', '_blank')
  })

  it("lists a joint sitting once, with a quiet way to its other captures (the server's keys)", () => {
    useStenogrameSittings.mockReturnValue(
      sittingsAnswer([
        session({
          sessionKey: 'cdep:9080',
          chamber: 'comun',
          duplicateGroupKey: 'joint:2026-10-20',
          isPreferredCapture: true,
          alternateCaptureKeys: ['cdep:9081', 'senat:senate_stenogram:2026:10:9789:0'],
        }),
      ]),
    )
    renderPage()
    const day = screen.getAllByRole('row').find((row) => within(row).queryByRole('rowheader'))!
    expect(within(day).getAllByRole('cell')[2]).toHaveTextContent('Alte capturi ale ședinței')
    expect(screen.getByRole('link', { name: 'Captura aceleiași ședințe: Senat' })).toHaveAttribute('href', '/parlament/stenograme/sedinte/senat:senate_stenogram:2026:10:9789:0')
    expect(screen.getByRole('link', { name: 'Captura aceleiași ședințe: Camera Deputaților' })).toHaveAttribute('href', '/parlament/stenograme/sedinte/cdep:9081')
  })

  it('says "no date" once for undated sittings: the heading, not each row', () => {
    useStenogrameSittings.mockReturnValue(
      sittingsAnswer([
        session({
          sessionKey: 'cdep:p1',
          sessionDate: undefined,
          sessionDateSource: 'none',
          availability: 'PARTIAL',
          startTimeText: '8,32',
          endTimeText: undefined,
          speechCount: 0,
        }),
        session({
          sessionKey: 'cdep:p2',
          sessionDate: undefined,
          sessionDateSource: 'none',
          availability: 'PARTIAL',
          startTimeText: undefined,
          endTimeText: undefined,
          speechCount: 0,
        }),
      ]),
    )
    renderPage()
    expect(screen.getAllByText('Fără dată publicată în sursă')).toHaveLength(1)
    const rowHeader = screen.getByRole('rowheader')
    // Empty to the eye (and hidden on a phone); named for a screen reader only.
    expect(rowHeader.querySelector('.sr-only')).toHaveTextContent('Fără dată publicată')
    expect(rowHeader.textContent).toBe('Fără dată publicată')
    // Hours as printed by the source; no zero counts for a sitting without text.
    expect(screen.getByText('8,32')).toBeInTheDocument()
    expect(screen.queryByText(/0 intervenții/u)).not.toBeInTheDocument()
  })

  it('says a capped total as an estimate', () => {
    useStenogrameSittings.mockReturnValue(sittingsAnswer([session()], { total: 10_000, totalEstimated: true }))
    renderPage()
    expect(screen.getByText(/peste 10/u).closest('[data-steno-count]')).toHaveTextContent(/peste 10[.,]000\s+de ședințe/u)
  })
})

describe('the bar', () => {
  it('pins under the section bar from `sm`, never over it, and not on a phone', () => {
    const { container } = renderPage()
    const bar = container.querySelector('[data-steno-toolbar]')!
    expect(bar.className).toContain('sm:sticky')
    expect(bar.className).toContain(`sm:${PARLIAMENT_UNDER_BAR_TOP_CLASS}`)
    expect(bar.className).not.toMatch(/(^|\s)(sticky|top-0|sm:top-0)(\s|$)/u)
    expect(bar.className).toContain('bg-background')
  })

  it('switches views by links that keep the other keys (the language too) and drop the availability', () => {
    renderPage({ an: 2025, disponibilitate: 'COMPLETE', ...({ lang: 'en' } as object) })
    const views = screen.getByRole('navigation', { name: 'Mod de citire a stenogramelor' })
    expect(within(views).getByRole('link', { name: 'Ședințe' })).toHaveAttribute('aria-current', 'page')
    const interventions = within(views).getByRole('link', { name: 'Intervenții' })
    expect(interventions.getAttribute('href')).toBe('.?an=2025&lang=en&view=interventii')
  })

  it('writes a year as a number in place', async () => {
    // A touch screen: the year is the phone's own picker (a native select).
    const coarse = (query: string) => ({
      matches: query.includes('coarse'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })
    vi.spyOn(window, 'matchMedia').mockImplementation(coarse as unknown as typeof window.matchMedia)
    renderPage()
    await userEvent.selectOptions(screen.getByLabelText('Anul ședințelor'), '2025')
    expect(lastWrittenSearch()).toEqual({ an: 2025 })
  })
})

describe('chips and clearing', () => {
  it('shows a chip only for a filter the bar does not show', () => {
    renderPage({ an: 2026, q: 'buget' })
    expect(document.querySelector('[data-steno-chips]')).toBeNull()
  })

  it('names the speaker, and its ✕ clears both speaker keys', async () => {
    renderPage({ vorbitor: '2:2024:1' })
    expect(screen.getByText(/Vorbitor:/u)).toHaveTextContent('Vorbitor: Ana Exemplu')
    currentSearch = { vorbitor: '2:2024:1', persoana: 29283 }
    await userEvent.click(screen.getByRole('button', { name: 'Elimină filtrul de vorbitor' }))
    expect(lastWrittenSearch()).toEqual({})
  })

  it("keeps the year when clearing on interventions, where it is the list's bound", async () => {
    renderPage({ view: 'interventii', an: 2025, camera: 'senat', from: '2025-03-01', to: '2025-03-31' })
    currentSearch = { view: 'interventii', an: 2025, camera: 'senat', from: '2025-03-01', to: '2025-03-31', lang: 'en' }
    await userEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(lastWrittenSearch()).toEqual({ view: 'interventii', an: 2025, lang: 'en' })
  })
})

describe('the calendar', () => {
  it('is closed until asked for, and opens above the rows', async () => {
    renderPage()
    expect(document.querySelector('[data-steno-calendar]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Calendar/u }))
    expect(document.querySelector('[data-steno-calendar]')).not.toBeNull()
  })

  it('is not offered while the sittings are filtered by availability (the days count turns)', () => {
    renderPage({ disponibilitate: 'SOURCE_ONLY' })
    expect(screen.queryByRole('button', { name: /Calendar/u })).toBeNull()
  })
})

describe('honest states on the sittings', () => {
  it('a dead text search says so, and offers the same words in Intervenții', () => {
    useStenogrameSittings.mockReturnValue({
      ...idle,
      isError: true,
      error: new GraphQLRequestError('search down', { graphQLErrors: [{ message: 'projection unavailable', extensions: { code: 'SEARCH_UNAVAILABLE' } }] }),
    })
    renderPage({ q: 'buget' })
    expect(screen.getByRole('alert')).toHaveTextContent('Căutarea în textul ședințelor nu este disponibilă acum.')
    expect(screen.getByRole('link', { name: /Caută „buget” în intervenții/u })).toHaveAttribute('href', '.?q=buget&view=interventii')
    expect(screen.queryByText('Nicio ședință nu corespunde criteriilor selectate.')).toBeNull()
  })

  it('tells "nothing for these filters" from "nothing published"', () => {
    useStenogrameSittings.mockReturnValue(sittingsAnswer([]))
    const { unmount } = renderPage({ camera: 'senat' })
    expect(screen.getByText('Nicio ședință nu corespunde criteriilor selectate.')).toBeInTheDocument()
    unmount()
    renderPage()
    expect(screen.getByText('Nu există stenograme publicate.')).toBeInTheDocument()
  })

  it("pulses in the rows' place while loading", () => {
    useStenogrameSittings.mockReturnValue({ ...idle, isLoading: true })
    renderPage()
    expect(screen.getByLabelText('Se încarcă lista de ședințe')).toHaveAttribute('aria-busy', 'true')
  })

  it('offers the next thirty to a signed-in reader, the sign-in control to everyone else', () => {
    useStenogrameSittings.mockReturnValue({ ...sittingsAnswer([session()], { hasNextPage: true, endCursor: 'c1' }), hasNextPage: true })
    const { unmount } = renderPage()
    expect(screen.getByRole('button', { name: 'Următoarele 30 de ședințe' })).toBeInTheDocument()
    unmount()
    auth.value = auth.anonymous
    renderPage()
    expect(screen.queryByRole('button', { name: 'Următoarele 30 de ședințe' })).toBeNull()
    expect(screen.getByRole('button', { name: /Autentifică-te pentru a vedea mai mult/u })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })
})

describe('fix pass 2 (review B4–B9)', () => {
  it('B5: a later page that failed keeps the rows read, and says so at the foot with a retry for that page', async () => {
    const fetchNextPage = vi.fn()
    useStenogrameSittings.mockReturnValue({
      ...sittingsAnswer([session()], { hasNextPage: true, endCursor: 'c1' }),
      hasNextPage: true,
      isError: true,
      isFetchNextPageError: true,
      error: new Error('network'),
      fetchNextPage,
    })
    renderPage()
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Următoarele rânduri nu s-au încărcat; cele de mai sus rămân.')
    expect(screen.queryByText('Lista de ședințe nu s-a încărcat.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Următoarele 30 de ședințe' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(fetchNextPage).toHaveBeenCalled()
  })

  it('B5: the same on the interventions; a first page that failed is still the list failing', () => {
    useStenogrameSpeeches.mockReturnValue({ ...speechesAnswer([speech()], { hasNextPage: true }), hasNextPage: true, isError: true, isFetchNextPageError: true, error: new Error('network') })
    const { unmount } = renderPage({ view: 'interventii', an: 2026 })
    expect(screen.getAllByRole('link', { name: /Dezbatere despre bugetul/u }).length).toBeGreaterThan(0)
    expect(screen.getByRole('alert')).toHaveTextContent('Următoarele rânduri nu s-au încărcat')
    unmount()
    useStenogrameSpeeches.mockReturnValue({ ...idle, isError: true, error: new Error('network') })
    renderPage({ view: 'interventii', an: 2026 })
    expect(screen.getByRole('alert')).toHaveTextContent('Lista de intervenții nu s-a încărcat.')
  })

  it('hides the intervention year when a speaker or a date bounds the list', () => {
    const { unmount } = renderPage({ view: 'interventii', vorbitor: '2:2024:1' })
    expect(screen.queryByLabelText('Anul intervențiilor')).toBeNull()
    unmount()
    // A single date gives its own year.
    const second = renderPage({ view: 'interventii', vorbitor: '2:2024:1', from: '2025-03-01' })
    expect(screen.queryByLabelText('Anul intervențiilor')).toBeNull()
    second.unmount()
    renderPage({ vorbitor: '2:2024:1' })
    expect(screen.getByLabelText('Anul ședințelor')).toBeInTheDocument()
  })

  it('B6: without a year in the address, the interventions wait for the years with turns, then read the newest', () => {
    useParliamentSpeechActivity.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    // A disabled read holds no data.
    useStenogrameSpeeches.mockReturnValue({ ...idle })
    const { unmount } = renderPage({ view: 'interventii' })
    expect(useStenogrameSpeeches).toHaveBeenLastCalledWith(expect.anything(), undefined, false)
    expect(screen.getByLabelText('Se încarcă lista de intervenții')).toBeInTheDocument()
    expect(screen.queryByText(/Nu există intervenții consemnate/u)).toBeNull()
    unmount()
    // January: nothing yet in the new year; the activity read names last year as the newest.
    useParliamentSpeechActivity.mockReturnValue({ data: { year: 2027, days: [], availableYears: [2025, 2026], searchDepth: null }, isLoading: false, isError: false })
    renderPage({ view: 'interventii' })
    expect(useStenogrameSpeeches).toHaveBeenLastCalledWith({ spokenAt: { gte: '2026-01-01', lte: '2026-12-31' } }, undefined, true)
  })

  it('B6: a failed activity read does not hold the list: it reads the current year', () => {
    useParliamentSpeechActivity.mockReturnValue({ data: undefined, isLoading: false, isError: true })
    renderPage({ view: 'interventii' })
    const year = String(new Date().getFullYear())
    expect(useStenogrameSpeeches).toHaveBeenLastCalledWith({ spokenAt: { gte: `${year}-01-01`, lte: `${year}-12-31` } }, undefined, true)
  })

  it('B7: a read paused offline (no data, not loading, no error) pulses, never "nothing published"', () => {
    useStenogrameSittings.mockReturnValue({ ...idle })
    const { unmount } = renderPage()
    expect(screen.getByLabelText('Se încarcă lista de ședințe')).toBeInTheDocument()
    expect(screen.queryByText('Nu există stenograme publicate.')).toBeNull()
    unmount()
    useStenogrameSpeeches.mockReturnValue({ ...idle })
    renderPage({ view: 'interventii', an: 2026 })
    expect(screen.getByLabelText('Se încarcă lista de intervenții')).toBeInTheDocument()
    expect(screen.queryByText(/Nu există intervenții consemnate/u)).toBeNull()
  })

  it('B9: the chip says the speaker failed to load, not „necunoscut”, when the read failed', () => {
    useStenogramePerson.mockReturnValue({ data: undefined, isError: true, refetch: vi.fn() })
    const { unmount } = renderPage({ persoana: 29283 })
    expect(screen.getByText(/Vorbitor:/u)).toHaveTextContent('Vorbitor: nu s-a încărcat')
    unmount()
    useStenogramePerson.mockReturnValue({ data: null, isError: false, refetch: vi.fn() })
    renderPage({ persoana: 29283 })
    expect(screen.getByText(/Vorbitor:/u)).toHaveTextContent('Vorbitor: necunoscut')
  })
})

describe('the interventions', () => {
  it('groups turns under their sitting, with the way into the whole sitting', () => {
    useStenogrameSpeeches.mockReturnValue(speechesAnswer([speech(), speech({ speechKey: 'canon:cdep:9094#00002', speaker: null, speakerName: 'Domnul Prim-Ministru' })]))
    renderPage({ view: 'interventii' })
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1)
    expect(screen.getByRole('link', { name: /Toată ședința/u })).toHaveAttribute('href', '/parlament/stenograme/sedinte/cdep:9094')
    expect(screen.getByRole('link', { name: 'Ana Exemplu' })).toHaveAttribute('href', '/parlament/membri/2:2024:1/interventii')
    expect(screen.getByText('Domnul Prim-Ministru')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Dezbatere despre bugetul/u })[0]).toHaveAttribute(
      'href',
      '/parlament/stenograme/sedinte/cdep:9094?interventie=canon%3Acdep%3A9094%2300001',
    )
  })

  it('binds the list to the year, and says how deep the words were searched with the one-click step to the full text', () => {
    useStenogrameSpeeches.mockReturnValue(speechesAnswer([speech()], { searchDepth: 'TITLE_SUMMARY' }))
    renderPage({ view: 'interventii', an: 2025, q: 'buget' })
    expect(useStenogrameSpeeches).toHaveBeenCalledWith({ spokenAt: { gte: '2025-01-01', lte: '2025-12-31' } }, 'buget', true)
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent('titlurile și rezumatele')
    expect(within(note).getByRole('link', { name: 'caută în ultimele 3 luni din 2025' })).toHaveAttribute(
      'href',
      '.?view=interventii&an=2025&q=buget&from=2025-10-01&to=2025-12-31',
    )
  })

  it('offers the full-text step in the year the period reads, not the bar’s', () => {
    useStenogrameSpeeches.mockReturnValue(speechesAnswer([speech()], { searchDepth: 'TITLE_SUMMARY' }))
    renderPage({ view: 'interventii', an: 2026, q: 'buget', from: '2024-03-01' })
    const link = within(screen.getByRole('note')).getByRole('link', { name: 'caută în ultimele 3 luni din 2024' })
    expect(link.getAttribute('href')).toContain('from=2024-10-01&to=2024-12-31')
  })
})

describe('a speaker across legislatures (`persoana`)', () => {
  const person = {
    personId: '29283',
    name: 'Ponta Victor-Viorel',
    mandates: [
      { mandateKey: '2:2024:248', chamber: 'camera_deputatilor', legislature: '2024' },
      { mandateKey: '2:2016:226', chamber: 'camera_deputatilor', legislature: '2016' },
    ],
  }

  it("waits for the person's mandates before any list reads", () => {
    useStenogramePerson.mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })
    renderPage({ persoana: 29283 })
    // The address holds the id as a number (written unquoted); the API is asked for it as text.
    expect(useStenogramePerson).toHaveBeenLastCalledWith('29283')
    expect(useStenogrameSittings).toHaveBeenLastCalledWith(undefined, undefined, false)
    expect(screen.getByLabelText('Se încarcă lista de ședințe')).toBeInTheDocument()
  })

  it('reads every mandate of the person, and names them in the chip', () => {
    useStenogramePerson.mockReturnValue({ data: person, isError: false, refetch: vi.fn() })
    renderPage({ persoana: 29283 })
    expect(useStenogrameSittings).toHaveBeenLastCalledWith({ mandateKey: { in: ['2:2024:248', '2:2016:226'] } }, undefined, true)
    expect(screen.getByText(/Vorbitor:/u)).toHaveTextContent('Vorbitor: Ponta Victor-Viorel')
  })

  it('on interventions, a person is their whole record: no year bound', () => {
    useStenogramePerson.mockReturnValue({ data: person, isError: false, refetch: vi.fn() })
    renderPage({ view: 'interventii', persoana: 29283 })
    expect(useStenogrameSpeeches).toHaveBeenLastCalledWith({ mandateKey: { in: ['2:2024:248', '2:2016:226'] } }, undefined, true)
    expect(document.querySelector('[data-steno-count]')).toHaveTextContent('din toți anii')
  })

  it('says a person it cannot read as a failure with a retry, and an unknown one as not found', () => {
    const refetch = vi.fn()
    useStenogramePerson.mockReturnValue({ data: undefined, isError: true, refetch })
    const { unmount } = renderPage({ persoana: 1 })
    expect(screen.getByRole('alert')).toHaveTextContent('Vorbitorul ales nu s-a încărcat.')
    unmount()
    useStenogramePerson.mockReturnValue({ data: null, isError: false, refetch })
    renderPage({ persoana: 1 })
    expect(screen.getByText('Vorbitorul din adresă nu a fost găsit în datele Parlamentului.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('lets `vorbitor` win when both are set, without reading the person', () => {
    renderPage({ vorbitor: '2:2024:1', persoana: 29283 })
    expect(useStenogramePerson).toHaveBeenLastCalledWith(undefined)
    expect(useStenogrameSittings).toHaveBeenLastCalledWith({ mandateKey: { eq: '2:2024:1' } }, undefined, true)
  })
})

it.each([
  ['2024-01-01', '2025-01-01', /366 de zile/],
  ['2026-02-01', '2026-01-01', /Data de început/],
] as const)('explains invalid speech dates %s to %s before fetching', (from, to, warning) => {
  renderPage({ view: 'interventii', from, to })
  expect(useStenogrameSpeeches).toHaveBeenLastCalledWith(expect.anything(), undefined, false)
  expect(screen.getByRole('alert')).toHaveTextContent(warning)
})

it('allows a longer interval with a mandate', () => {
  renderPage({ view: 'interventii', vorbitor: '2:2024:1', from: '2024-01-01', to: '2025-12-31' })
  expect(useStenogrameSpeeches).toHaveBeenLastCalledWith(expect.anything(), undefined, true)
})

it('moves keyboard focus into filters and restores it on Escape', async () => {
  renderPage()
  const opener = screen.getByRole('button', { name: 'Filtre' })
  opener.focus()
  await userEvent.keyboard('{Enter}')
  const dialog = screen.getByRole('dialog')
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
  await userEvent.tab()
  expect(dialog).toContainElement(document.activeElement as HTMLElement)
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(opener).toHaveFocus())
})
