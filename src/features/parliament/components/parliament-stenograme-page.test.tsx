import { fireEvent, render, screen, within } from '@testing-library/react'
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
const useStenogrameSpeechSearch = vi.fn()
const useStenogramePerson = vi.fn()
const useParliamentSpeechActivity = vi.fn()

vi.mock('../hooks/use-stenograme-lists', () => ({
  useStenogrameSittings: (...args: unknown[]) => useStenogrameSittings(...args) as unknown,
  useStenogrameSpeeches: (...args: unknown[]) => useStenogrameSpeeches(...args) as unknown,
  useStenogrameSpeechSearch: (...args: unknown[]) => useStenogrameSpeechSearch(...args) as unknown,
  useStenogramePerson: (...args: unknown[]) => useStenogramePerson(...args) as unknown,
  useStenogrameSpeakerSearch: () => ({ data: undefined, isLoading: false, isError: false, isPlaceholderData: false, refetch: vi.fn() }),
}))
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentSpeechActivity: (...args: unknown[]) => useParliamentSpeechActivity(...args) as unknown,
  useParliamentMember: () => ({ data: { firstName: 'Ana', lastName: 'Exemplu' } }),
}))

const useTranscriptGaps = vi.fn()
vi.mock('../hooks/use-transcript-gaps', () => ({ useTranscriptGaps: () => useTranscriptGaps() as unknown }))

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

const searchOff = { ...idle, isError: true, error: new GraphQLRequestError('off', { graphQLErrors: [{ message: 'off', extensions: { code: 'SEARCH_UNAVAILABLE' } }] }) }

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
  // The ranked search is off unless a test turns it on: the interventions then keep the search by year.
  useStenogrameSpeechSearch.mockReset().mockReturnValue(searchOff)
  useStenogramePerson.mockReset().mockReturnValue({ data: undefined, isError: false, refetch: vi.fn() })
  useTranscriptGaps.mockReset().mockReturnValue([])
  useParliamentSpeechActivity.mockReset().mockReturnValue({ data: { year: 2026, days: [], availableYears: [2026, 2025], searchDepth: null }, isLoading: false, isError: false })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("where a chamber's transcripts stop", () => {
  const noteFor = (search: ParliamentSpeechesSearch) => {
    useTranscriptGaps.mockReturnValue([{ chamber: 'senat', lastSitting: '2026-11-16', lastVote: '2026-12-21' }])
    const { unmount } = render(<ParliamentStenogramePage search={search} transcriptsDue="2026-12-03" />)
    const note = screen.queryAllByRole('note').find((element) => element.textContent?.includes('Cea mai nouă stenogramă a Senatului'))
    const text = note?.textContent
    unmount()
    return text
  }

  it('is said over the sittings, the interventions and a search, with both days', () => {
    expect(noteFor({})).toMatch(/16.*2026.*Senatul a votat și după aceea.*21/u)
    expect(noteFor({ camera: 'senat' })).toBeDefined()
    expect(noteFor({ view: 'interventii' })).toBeDefined()
    useStenogrameSpeechSearch.mockReturnValue({ ...idle, data: { pages: [{ speeches: [], search: undefined, hasNextPage: false, endCursor: null }] } })
    expect(noteFor({ view: 'interventii', q: 'buget' })).toBeDefined()
  })

  it('is left out where the list does not show that chamber, or ends before that day', () => {
    expect(noteFor({ camera: 'camera' })).toBeUndefined()
    expect(noteFor({ vorbitor: '2:2024:6' })).toBeUndefined()
    expect(noteFor({ an: 2025 })).toBeUndefined()
    expect(noteFor({ from: '2026-11-01', to: '2026-11-16' })).toBeUndefined()
    // The period wins over the year, as in the list; a year that holds the gap keeps the note.
    expect(noteFor({ an: 2025, from: '2026-11-01' })).toBeDefined()
    expect(noteFor({ an: 2026 })).toBeDefined()
  })

  it('follows the interventions where they bound themselves', () => {
    // A start alone ends with its year there; the sittings and the ranked search go on to today.
    expect(noteFor({ view: 'interventii', from: '2025-03-01' })).toBeUndefined()
    expect(noteFor({ view: 'interventii', from: '2026-03-01' })).toBeDefined()
    expect(noteFor({ from: '2025-03-01' })).toBeDefined()
    // Words with no match this year, and the ranked search off: the page moves to the newest year with one.
    useStenogrameSpeeches.mockReturnValue(speechesAnswer([], { total: 0 }))
    useParliamentSpeechActivity.mockReturnValue({ data: { year: 2026, days: [], availableYears: [2019], searchDepth: null }, isLoading: false, isError: false })
    expect(noteFor({ view: 'interventii', q: 'buget' })).toBeUndefined()
  })

  it('says nothing while nothing is missing', () => {
    render(<ParliamentStenogramePage search={{}} transcriptsDue="2026-12-03" />)
    expect(screen.queryByText(/Cea mai nouă stenogramă/u)).not.toBeInTheDocument()
  })
})

function renderPage(search: ParliamentSpeechesSearch = {}) {
  currentSearch = { ...search }
  return render(<ParliamentStenogramePage search={search} transcriptsDue="2026-12-03" />)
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

  /** A touch screen: the year is the phone's own picker (a native select). */
  const onTouch = () => {
    const coarse = (query: string) => ({
      matches: query.includes('coarse'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })
    vi.spyOn(window, 'matchMedia').mockImplementation(coarse as unknown as typeof window.matchMedia)
  }

  it('writes a year as a number in place', async () => {
    onTouch()
    renderPage()
    await userEvent.selectOptions(screen.getByLabelText('Anul ședințelor'), '2025')
    expect(lastWrittenSearch()).toEqual({ an: 2025 })
  })

  it('a year chosen over dates takes their place: the dates would win and the list would not change', async () => {
    onTouch()
    renderPage({ from: '2026-12-16', to: '2026-12-16', camera: 'senat' })
    await userEvent.selectOptions(screen.getByLabelText('Anul ședințelor'), '2024')
    expect(lastWrittenSearch()).toEqual({ an: 2024, camera: 'senat' })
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

// The suite has no locale set, so dates print in English here; the integration spec reads them in Romanian.
describe('the sittings under a text search (owner, 22 Dec 2026)', () => {
  const text = 'Banii pentru primării vin târziu.'
  const bestSpeech = {
    speechKey: 'canon:cdep:7#00054',
    speakerName: 'Ana Exemplu',
    excerpt: { text, matches: ['Banii', 'pentru', 'primării'].map((word) => ({ start: text.indexOf(word), end: text.indexOf(word) + word.length })) },
  }
  const found = [
    session({ sessionKey: 'cdep:7', sessionDate: '2008-03-18', bestSpeech }),
    session({ sessionKey: 'senat:9', chamber: 'senat', sessionDate: '2026-11-25' }),
    session({ sessionKey: 'cdep:8', sessionDate: '2008-03-04' }),
  ]
  const answer = (extra: Record<string, unknown> = {}) =>
    sittingsAnswer(found, { total: 100, totalEstimated: true, search: { asOf: '2026-12-22T22:30:00Z', stale: false }, ...extra })

  it('is a flat list in the order served, each row with its full date, and no month headings or table', () => {
    useStenogrameSittings.mockReturnValue(answer())
    renderPage({ q: 'banii pentru primării' })
    const list = screen.getByRole('list', { name: 'Ședințele găsite, cele mai potrivite primele' })
    expect(
      within(list)
        .getAllByRole('heading')
        .map((heading) => heading.textContent),
    ).toEqual(['Tuesday, 18 March 2008', 'Wednesday, 25 November 2026', 'Tuesday, 4 March 2008'])
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('opens the reader at the best speech, and marks the words that say something', () => {
    useStenogrameSittings.mockReturnValue(answer())
    const { container } = renderPage({ q: 'banii pentru primării' })
    const excerpts = container.querySelectorAll('[data-steno-excerpt]')
    expect(excerpts).toHaveLength(1)
    expect(excerpts[0]?.closest('a')).toHaveTextContent('Ana Exemplu · Banii pentru primării vin târziu.')
    expect(decodeURIComponent(excerpts[0]?.closest('a')?.getAttribute('href') ?? '')).toBe('/parlament/stenograme/sedinte/cdep:7?interventie=canon:cdep:7#00054')
    expect([...container.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['Banii', 'primării'])
  })

  it('still names and opens a best speech that has no excerpt', () => {
    useStenogrameSittings.mockReturnValue(sittingsAnswer([session({ bestSpeech: { speechKey: 's1', speakerName: 'Ana Exemplu' } })]))
    renderPage({ q: 'bani' })
    expect(screen.getByRole('link', { name: /^Ana Exemplu.*Citește intervenția în stenogramă$/u })).toHaveAttribute('href', expect.stringContaining('interventie=s1'))
  })

  it("says the order and the index's day in Romanian time, never a number, and offers no calendar", () => {
    useStenogrameSittings.mockReturnValue(answer())
    const { container } = renderPage({ q: 'bani' })
    expect(container.querySelector('[data-steno-count]')).toHaveTextContent(/^Cele mai potrivite ședințe primele · căutare actualizată la 23 December 2026$/u)
    expect(screen.queryByRole('button', { name: 'Calendar' })).toBeNull()
  })

  it('keeps the results of an index that is too old, and says what may be missing', () => {
    useStenogrameSittings.mockReturnValue(answer({ search: { asOf: '2026-12-01T10:00:00Z', stale: true } }))
    const { container } = renderPage({ q: 'bani' })
    expect(container.querySelector('[data-steno-count]')).toHaveTextContent('1 December 2026; poate să nu cuprindă ședințele recente')
    expect(container.querySelectorAll('[data-steno-row]')).toHaveLength(3)
  })

  it('says where a full list ends, only on its last page', () => {
    useStenogrameSittings.mockReturnValue(answer())
    const { container, unmount } = renderPage({ q: 'bani' })
    expect(container.querySelector('[data-steno-search-end]')).toHaveTextContent('Lista se oprește la primele 100 de ședințe.')
    unmount()
    useStenogrameSittings.mockReturnValue({ ...answer({ hasNextPage: true, endCursor: 'c1' }), hasNextPage: true })
    const again = renderPage({ q: 'bani' })
    expect(again.container.querySelector('[data-steno-search-end]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Mai multe ședințe' })).toBeInTheDocument()
  })

  it('prints a sitting once when two pages both hold it, in its better place', () => {
    const page = (sessions: typeof found) => ({ sessions, total: 100, totalEstimated: true, hasNextPage: false, endCursor: null })
    useStenogrameSittings.mockReturnValue({ ...idle, data: { pages: [page(found.slice(0, 2)), page([...found.slice(0, 1), ...found.slice(2)])] } })
    const { container } = renderPage({ q: 'bani' })
    expect([...container.querySelectorAll('[data-steno-row]')].map((row) => row.getAttribute('data-session-key'))).toEqual(['cdep:7', 'senat:9', 'cdep:8'])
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

  it('PERF-001: without a year in the address, the interventions read the current year at once and ask for no years', () => {
    renderPage({ view: 'interventii' })
    const year = String(new Date().getFullYear())
    expect(useStenogrameSpeeches).toHaveBeenLastCalledWith({ spokenAt: { gte: `${year}-01-01`, lte: `${year}-12-31` } }, undefined, true)
    expect(useParliamentSpeechActivity.mock.calls.every(([asked]) => asked === 0)).toBe(true)
  })

  describe('in January, before the new year has a speech', () => {
    /** 2027 has none; every other year answers with a row. */
    const byYear = (filter: { spokenAt?: { gte?: string } } | undefined, _q: unknown, enabled: boolean) =>
      !enabled ? { ...idle } : filter?.spokenAt?.gte?.startsWith('2027') ? speechesAnswer([]) : speechesAnswer()
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-10T10:00:00Z') })
      useStenogrameSpeeches.mockImplementation(byYear)
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('shows the year before at once: every year has speeches, so none is asked for', () => {
      const { container } = renderPage({ view: 'interventii' })
      expect(screen.getAllByLabelText('Anul intervențiilor')[0]).toHaveTextContent('2026')
      expect(container.querySelectorAll('[data-steno-speeches] [data-steno-row]')).toHaveLength(1)
      expect(useParliamentSpeechActivity.mock.calls.every(([asked]) => asked === 0)).toBe(true)
    })

    describe('under words, where the ranked search is off', () => {
      const words = { view: 'interventii', q: 'buget' } as const

      it('asks which year has a match, and pulses instead of saying that there is none', () => {
        useParliamentSpeechActivity.mockReturnValue({ data: undefined, isLoading: true, isError: false })
        renderPage(words)
        expect(useParliamentSpeechActivity.mock.lastCall).toEqual([2027, undefined, 'buget'])
        expect(screen.getByLabelText('Se încarcă lista de intervenții')).toBeInTheDocument()
        expect(screen.queryByText(/Nicio intervenție/u)).toBeNull()
      })

      it('shows the newest year with a match', () => {
        useParliamentSpeechActivity.mockReturnValue({ data: { year: 2027, days: [], availableYears: [2019, 2024], searchDepth: null }, isLoading: false, isError: false })
        const { container } = renderPage(words)
        expect(screen.getAllByLabelText('Anul intervențiilor')[0]).toHaveTextContent('2024')
        expect(container.querySelectorAll('[data-steno-speeches] [data-steno-row]')).toHaveLength(1)
      })

      it('says that nothing matches when the years cannot be read, or none has a match', () => {
        useParliamentSpeechActivity.mockReturnValue({ data: undefined, isLoading: false, isError: true })
        const { unmount } = renderPage(words)
        expect(screen.getByText('Nicio intervenție nu corespunde criteriilor selectate.')).toBeInTheDocument()
        unmount()
        useParliamentSpeechActivity.mockReturnValue({ data: { year: 2027, days: [], availableYears: [], searchDepth: null }, isLoading: false, isError: false })
        renderPage(words)
        expect(screen.getByText('Nicio intervenție nu corespunde criteriilor selectate.')).toBeInTheDocument()
      })
    })

    it('stays on a year the reader chose, empty or not', () => {
      renderPage({ view: 'interventii', an: 2027 })
      expect(screen.getByText('Nu există intervenții consemnate pentru anul 2027.')).toBeInTheDocument()
      expect(useParliamentSpeechActivity.mock.calls.every(([asked]) => asked === 0)).toBe(true)
    })
  })

  it.each([
    [undefined, 1996],
    ['camera', 1996],
    ['senat', 2002],
  ] as const)('offers every year the transcripts cover (chamber: %s, from %i), newest first, without asking for them', async (camera, first) => {
    renderPage({ view: 'interventii', camera })
    const control = screen.getAllByLabelText('Anul intervențiilor')[0]!
    await userEvent.click(control)
    // The device's own picker on a touch screen, a list elsewhere: the chamber's options are neither.
    const years = within(control.tagName === 'SELECT' ? control : screen.getByRole('listbox')).getAllByRole('option').map((option) => Number(option.textContent))
    expect(years[0]).toBe(new Date().getFullYear())
    expect(years[years.length - 1]).toBe(first)
    expect(years).toHaveLength(new Date().getFullYear() - first + 1)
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

describe('the interventions under a text search (owner, 22 Dec 2026)', () => {
  const text = 'Descentralizare fără bani nu există.'
  const found = (overrides: Record<string, unknown> = {}) => ({
    speechKey: 'canon:cdep:7#00054',
    sessionKey: 'cdep:7',
    chamber: 'camera_deputatilor',
    sessionDate: '2008-03-18',
    speakerName: 'Ana Exemplu',
    mandateKey: '2:2004:1',
    sourceUrl: 'https://www.cdep.ro/steno',
    sourceUrlKind: 'exact',
    excerpt: { text, matches: [{ start: 0, end: 15 }] },
    ...overrides,
  })
  const page = (speeches = [found()], extra: Record<string, unknown> = {}) => ({
    speeches,
    hasNextPage: false,
    endCursor: null,
    search: { asOf: '2026-12-22T11:00:00Z', stale: false },
    ...extra,
  })
  const answer = (pages = [page()], extra: Record<string, unknown> = {}) => ({ ...idle, data: { pages }, ...extra })
  const words = { view: 'interventii', q: 'descentralizare' } as const

  it('lists the best matches of every year: the speaker, the day, and the excerpt opening the turn', () => {
    useStenogrameSpeechSearch.mockReturnValue(
      answer([page([found(), found({ speechKey: 'canon:senat:9#00001', sessionKey: 'senat:9', sessionDate: '2026-11-25', mandateKey: undefined, excerpt: undefined })])]),
    )
    const { container } = renderPage(words)
    const [first, second] = within(screen.getByRole('list', { name: 'Intervențiile găsite, cele mai potrivite primele' })).getAllByRole('listitem')
    expect(first).toHaveTextContent('Ana Exemplu18 March 2008')
    expect(within(first!).getByRole('link', { name: 'Ana Exemplu' })).toHaveAttribute('href', '/parlament/membri/2:2004:1/interventii')
    expect(
      decodeURIComponent(
        within(first!)
          .getByRole('link', { name: /Descentralizare fără bani/u })
          .getAttribute('href') ?? '',
      ),
    ).toBe('/parlament/stenograme/sedinte/cdep:7?interventie=canon:cdep:7#00054')
    // No place found for an excerpt: the turn still opens.
    expect(within(second!).getByRole('link', { name: 'Citește intervenția în stenogramă' })).toBeInTheDocument()
    expect(container.querySelector('[data-steno-count]')).toHaveTextContent(/^Cele mai potrivite intervenții primele · căutare actualizată la 22 December 2026$/u)
    expect(container.querySelector('[data-steno-depth]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Calendar' })).toBeNull()
  })

  it('clears a chosen year with the other filters: here the year is a choice, not the bound of the list', async () => {
    useStenogrameSpeechSearch.mockReturnValue(answer())
    renderPage({ ...words, an: 2019, camera: 'senat' })
    currentSearch = { ...words, an: 2019, camera: 'senat' }
    await userEvent.click(screen.getByRole('button', { name: 'Șterge filtrele' }))
    expect(lastWrittenSearch()).toEqual({ view: 'interventii' })
  })

  it('reads every year until one is chosen, and offers all the years with turns', () => {
    useStenogrameSpeechSearch.mockReturnValue(answer())
    const { unmount } = renderPage(words)
    expect(useStenogrameSpeechSearch).toHaveBeenLastCalledWith(undefined, 'descentralizare', true)
    expect(screen.getAllByLabelText('Anul intervențiilor')[0]).toHaveTextContent('Toți anii')
    unmount()
    renderPage({ ...words, an: 2019, camera: 'senat' })
    expect(useStenogrameSpeechSearch).toHaveBeenLastCalledWith({ chamber: { eq: 'senat' }, year: { eq: 2019 } }, 'descentralizare', true)
  })

  it('takes a period longer than a year, and says a period that ends before it starts', () => {
    useStenogrameSpeechSearch.mockReturnValue(answer())
    const { unmount } = renderPage({ ...words, from: '2015-01-01', to: '2024-12-31' })
    expect(useStenogrameSpeechSearch).toHaveBeenLastCalledWith({ sessionDate: { gte: '2015-01-01', lte: '2024-12-31' } }, 'descentralizare', true)
    expect(screen.queryByRole('alert')).toBeNull()
    unmount()
    useStenogrameSpeechSearch.mockReturnValue(idle)
    renderPage({ ...words, from: '2024-12-31', to: '2015-01-01' })
    expect(useStenogrameSpeechSearch.mock.lastCall?.[2]).toBe(false)
    expect(screen.getByRole('alert')).toHaveTextContent('Data de început nu poate fi după data de sfârșit.')
  })

  it('keeps the search by year, with its depth, where the ranked search is off', () => {
    const { container } = renderPage({ ...words, an: 2026 })
    expect(container.querySelector('[data-steno-depth]')).toHaveTextContent('titlurile și rezumatele')
    expect(useStenogrameSpeeches).toHaveBeenLastCalledWith({ spokenAt: { gte: '2026-01-01', lte: '2026-12-31' } }, 'descentralizare', true)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says a search that failed as a failure, never as the older list', () => {
    useStenogrameSpeechSearch.mockReturnValue({ ...idle, isError: true, error: new Error('network') })
    const { container } = renderPage(words)
    expect(screen.getByRole('alert')).toHaveTextContent('Lista de intervenții nu s-a încărcat.')
    expect(container.querySelector('[data-steno-speeches]')).toBeNull()
  })

  it('prints a speech once when two pages both hold it, and says no cap on a short list', () => {
    useStenogrameSpeechSearch.mockReturnValue(answer([page(), page([found({ speechKey: 'canon:cdep:7#00055' }), found()])]))
    const { container } = renderPage(words)
    expect(container.querySelectorAll('[data-steno-row]')).toHaveLength(2)
    expect(container.querySelector('[data-steno-search-end]')).toBeNull()
  })

  it('says how many a search shows at most to a reader who has read them all', () => {
    useStenogrameSpeechSearch.mockReturnValue(answer(Array.from({ length: 10 }, (_, index) => page([found({ speechKey: `canon:cdep:7#${String(index)}` })]))))
    const { container } = renderPage(words)
    expect(container.querySelector('[data-steno-search-end]')).toHaveTextContent('O căutare arată cel mult 200 de intervenții.')
  })

  it('keeps the rows read when a later page finds the search off, with a retry for that page', () => {
    useStenogrameSpeechSearch.mockReturnValue({ ...answer([page([found()], { hasNextPage: true })]), hasNextPage: true, isError: true, isFetchNextPageError: true, error: searchOff.error })
    const { container } = renderPage(words)
    expect(container.querySelectorAll('[data-steno-search-list] [data-steno-row]')).toHaveLength(1)
    expect(container.querySelector('[data-steno-speeches]')).toBeNull()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('stays on the list by year while new words are asked of a search that is off', () => {
    const { container, rerender } = renderPage({ ...words, an: 2026 })
    useStenogrameSpeechSearch.mockReturnValue(idle)
    rerender(<ParliamentStenogramePage search={{ ...words, q: 'buget', an: 2026 }} transcriptsDue="2026-12-03" />)
    expect(container.querySelector('[data-steno-speeches]')).not.toBeNull()
    // The search answers again: its list is back.
    useStenogrameSpeechSearch.mockReturnValue(answer())
    rerender(<ParliamentStenogramePage search={{ ...words, q: 'bani', an: 2026 }} transcriptsDue="2026-12-03" />)
    expect(container.querySelector('[data-steno-search-list]')).not.toBeNull()
  })

  it('counts a chosen year as a filter, as the sittings do', () => {
    useStenogrameSpeechSearch.mockReturnValue(answer())
    renderPage({ ...words, an: 2019 })
    expect(screen.getByRole('button', { name: /Filtre/u })).toHaveTextContent('1')
  })

  it('asks for no ranked search on the sittings or without words', () => {
    renderPage({ q: 'bani' })
    expect(useStenogrameSpeechSearch.mock.lastCall?.[2]).toBe(false)
    expect(useParliamentSpeechActivity.mock.calls.every(([asked]) => asked === 0)).toBe(true)
  })
})

describe('the search box', () => {
  it.each([
    ['sedinte', 600],
    ['interventii', 300],
  ] as const)('on %s sends the words once, %i ms after the last key', (view, pause) => {
    vi.useFakeTimers()
    try {
      renderPage({ view })
      const box = screen.getByRole('searchbox')
      fireEvent.change(box, { target: { value: 'ban' } })
      vi.advanceTimersByTime(pause - 1)
      fireEvent.change(box, { target: { value: 'bani' } })
      vi.advanceTimersByTime(pause - 1)
      expect(navigate).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(navigate).toHaveBeenCalledTimes(1)
      expect(lastWrittenSearch()).toMatchObject({ q: 'bani' })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('a speaker and the years (review of PERF-001)', () => {
  const period = () => screen.getByLabelText('Perioada afișată')
  const listed = async () => {
    await userEvent.click(period())
    return within(period().tagName === 'SELECT' ? period() : screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent)
  }

  it('lists in the calendar only the years when the speaker spoke, and every year without one', async () => {
    useParliamentSpeechActivity.mockReturnValue({ data: { year: 2026, days: [], availableYears: [2008, 2009, 2012], searchDepth: null }, isLoading: false, isError: false })
    const { unmount } = renderPage({ view: 'interventii', vorbitor: '2:2008:20' })
    await userEvent.click(screen.getByRole('button', { name: 'Calendar' }))
    expect(await listed()).toEqual(['Ultimele 12 luni', '2012', '2009', '2008'])
    unmount()
    useParliamentSpeechActivity.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    renderPage({ view: 'interventii' })
    await userEvent.click(screen.getByRole('button', { name: 'Calendar' }))
    expect(await listed()).toHaveLength(new Date().getFullYear() - 1996 + 2)
  })

  it('offers the full-text step in the last year the speaker spoke, not in the current one', () => {
    useStenogramePerson.mockReturnValue({
      data: { personId: '9', name: 'Ana Exemplu', mandates: [{ mandateKey: '2:2008:20', chamber: 'camera_deputatilor', legislature: '2008' }, { mandateKey: '2:2004:7', chamber: 'camera_deputatilor', legislature: '2004' }] },
      isError: false,
      refetch: vi.fn(),
    })
    useStenogrameSpeeches.mockReturnValue(speechesAnswer([speech({ spokenAt: '2012-06-20' })], { searchDepth: 'TITLE_SUMMARY' }))
    renderPage({ view: 'interventii', persoana: 9, q: 'buget' })
    expect(screen.getByRole('link', { name: 'caută în ultimele 3 luni din 2012' })).toBeInTheDocument()
  })
})
