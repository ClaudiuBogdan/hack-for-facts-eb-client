import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { ParliamentStenogramFailureError } from '../lib/parliament-stenogram-error'
import {
  ParliamentStenogramSegmentSchema,
  ParliamentStenogramSessionSchema,
  type ParliamentStenogramSegment,
  type ParliamentStenogramSession,
} from '@/schemas/parliament'
import { stubScrollIntoView } from '@/test/helpers'
import type { SittingDayRead } from '../hooks/use-stenogram-sitting-day'
import { segmentDomId } from '../lib/stenogram-toc'

const navigate = vi.fn()
/** The address the page is read at: a `search` function resolves against it. */
const router = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    children,
    to,
    params,
    search,
    className,
    onClick,
    preload,
    'aria-label': ariaLabel,
  }: {
    children: ReactNode
    to: string
    params?: Record<string, string>
    search?: Record<string, unknown> | ((previous: Record<string, unknown>) => Record<string, unknown>)
    className?: string
    onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void
    preload?: false | 'intent'
    'aria-label'?: string
  }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const next = typeof search === 'function' ? search(router.search) : (search ?? {})
    const query = new URLSearchParams(Object.entries(next).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]]))).toString()
    return (
      <a href={query ? `${path}?${query}` : path} className={className} onClick={onClick} aria-label={ariaLabel} data-preload={preload === undefined ? undefined : String(preload)}>
        {children}
      </a>
    )
  },
}))

const useParliamentTranscript = vi.fn()
const useParliamentSpeechContext = vi.fn()
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentTranscript: (key: string) => useParliamentTranscript(key) as unknown,
  useParliamentSpeechContext: (key: string) => useParliamentSpeechContext(key) as unknown,
}))

/** The browser-only reads (rosters, the plan, the day's votes), as the page receives them. */
const day = vi.hoisted(() => ({ value: undefined as unknown }))
vi.mock('../hooks/use-stenogram-sitting-day', () => ({ useStenogramSittingDay: () => day.value }))

const { ParliamentStenogramReaderPage } = await import('./parliament-stenogram-reader-page')
const { StenogramSittingNotFoundPage } = await import('./stenogram-sitting-not-found-page')

function dayRead(overrides: Partial<SittingDayRead> = {}, votes: Partial<SittingDayRead['votes']> = {}): SittingDayRead {
  return {
    groupOf: new Map(),
    groupsPending: false,
    groupsError: false,
    plannedAgenda: undefined,
    agendaPending: false,
    agendaError: false,
    agendaPoints: undefined,
    agendaPointsError: false,
    retryAgenda: vi.fn(),
    voteChamber: 'camera',
    ...overrides,
    votes: { enabled: true, isPending: false, isError: false, list: [], complete: true, figure: undefined, retry: vi.fn(), ...votes },
  }
}

function session(overrides: Partial<ParliamentStenogramSession> = {}): ParliamentStenogramSession {
  return ParliamentStenogramSessionSchema.parse({
    sessionKey: 'canon:s1',
    chamber: 'camera_deputatilor',
    sessionDate: '2026-05-13',
    sessionDateSource: 'stenogram_title',
    // The API serves the Chamber's title in English: the page must not print it as the name.
    title: 'Sittings of the Chamber of Deputies of May 13, 2026',
    sourceSystem: 'cdep_stenogram',
    availability: 'COMPLETE',
    sourceUrl: 'https://cdep.ro/steno/1',
    sourceUrlKind: 'exact',
    presidingText: 'domnul deputat Ion Popescu, vicepreşedinte al Camerei Deputaţilor',
    startTimeText: '10.00',
    endTimeText: '11.30',
    segmentCount: 7,
    speechCount: 4,
    speakerCount: 4,
    ...overrides,
  })
}

function segment(position: number, kind: ParliamentStenogramSegment['kind'], text: string, extra: Partial<ParliamentStenogramSegment> = {}): ParliamentStenogramSegment {
  return ParliamentStenogramSegmentSchema.parse({
    segmentKey: `canon:s1#${String(position)}`,
    sessionKey: 'canon:s1',
    position,
    kind,
    text,
    textChars: text.length,
    sourceUrl: 'https://cdep.ro/steno/1',
    sourceUrlKind: 'exact',
    ...extra,
  })
}

const SEGMENTS = [
  segment(0, 'CONTEXT', 'Şedinţa a început la ora 10.00.\n\nLucrările au fost conduse de domnul deputat Ion Popescu, asistat de doamna deputat Maria Ionescu, secretar.'),
  segment(1, 'SPEECH', 'Bună ziua. Începem.', { speakerName: 'Ion Popescu', speechKey: 'canon:sp:1', mandateKey: '2:2024:1' }),
  segment(2, 'SPEECH', 'Susțin proiectul privind sănătatea.\n\nAl doilea paragraf.', { speakerName: 'Maria Ionescu', speechKey: 'canon:sp:2', mandateKey: '2:2024:2' }),
  segment(3, 'CONTEXT', 'După pauză\n\n(Lucrările continuă.)'),
  segment(4, 'SPEECH', 'Guvernul susține.', { speakerName: 'Alexandru Nazare', speechKey: 'canon:sp:4', speakerResolution: 'NON_MEMBER_CAPACITY' }),
  segment(5, 'SPEECH', 'Încă o precizare.', { speakerName: 'Alexandru Nazare – ministrul finanțelor', speechKey: 'canon:sp:5', speakerResolution: 'NON_MEMBER_CAPACITY' }),
  segment(6, 'SPEECH', 'Mulțumesc.', { speakerName: 'Ion Popescu', speechKey: 'canon:sp:6', mandateKey: '2:2024:1' }),
]

const idleQuery = { data: undefined, isPending: false, isError: false, error: null, isLoading: false, refetch: vi.fn() }

function mockTranscript(sessionOverrides: Partial<ParliamentStenogramSession> = {}, segments = SEGMENTS, navigation: Record<string, unknown> = {}) {
  useParliamentTranscript.mockReturnValue({ ...idleQuery, data: { session: session(sessionOverrides), segments, totalSegments: segments.length, navigation, complete: true } })
}

beforeEach(() => {
  stubScrollIntoView()
  navigate.mockClear()
  router.search = {}
  day.value = dayRead()
  useParliamentTranscript.mockReturnValue(idleQuery)
  useParliamentSpeechContext.mockReturnValue({ ...idleQuery, data: null })
})

function renderReader(search: { interventie?: string; vorbitori?: string[] } = {}) {
  return render(<ParliamentStenogramReaderPage sessionKey="canon:s1" search={search} />)
}

/** The search the last navigation wrote, resolved against the current address. */
function lastSearch(): Record<string, unknown> {
  const call = navigate.mock.lastCall?.[0] as { search: (previous: Record<string, unknown>) => Record<string, unknown> }
  return call.search(router.search)
}

const NAME = 'Ședința Camerei Deputaților din 13 May 2026'

describe('the head says what the sitting was', () => {
  it('names the sitting from its date and chamber, one h1, never the served title', () => {
    mockTranscript()
    renderReader()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: NAME })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Sittings of the Chamber/ })).toBeNull()
    // The served title is kept for citation only, at the foot.
    expect(screen.getByText('Titlul tipărit la sursă: „Sittings of the Chamber of Deputies of May 13, 2026".')).toBeInTheDocument()
  })

  it('puts the chamber and the weekday over it, and the times, the chairs and the pauses under it', () => {
    mockTranscript()
    renderReader()
    expect(screen.getAllByText('Camera Deputaților')[0]).toBeInTheDocument()
    expect(screen.getByText('Wednesday')).toBeInTheDocument()
    expect(screen.getByText('de la 10.00 la 11.30 · condusă de Ion Popescu · o pauză')).toBeInTheDocument()
  })

  it('names no chair when the notes name nobody who spoke, never a guess', () => {
    mockTranscript({ presidingText: undefined }, SEGMENTS.filter((block) => block.position !== 0))
    renderReader()
    expect(screen.getByText('de la 10.00 la 11.30 · o pauză')).toBeInTheDocument()
    expect(screen.queryByText(/condusă de/)).toBeNull()
  })

  it('counts the turns and the speakers as people: a minister printed twice is one', () => {
    mockTranscript()
    renderReader()
    const figures = document.querySelector<HTMLElement>('[data-sitting-figures]')!
    expect(within(figures).getByText('5')).toBeInTheDocument()
    expect(within(figures).getByText('luări de cuvânt')).toBeInTheDocument()
    expect(within(figures).getByText('3')).toBeInTheDocument()
    expect(within(figures).getByText('vorbitori')).toBeInTheDocument()
  })

  it('keeps the votes figure’s room while it is read, shows a counted total, and never a zero', () => {
    mockTranscript()
    day.value = dayRead({}, { isPending: true })
    const { rerender } = renderReader()
    const figures = () => document.querySelector<HTMLElement>('[data-sitting-figures]')!
    expect(within(figures()).getByText('Se încarcă voturile zilei')).toBeInTheDocument()

    day.value = dayRead({}, { figure: 2 })
    rerender(<ParliamentStenogramReaderPage sessionKey="canon:s1" search={{}} />)
    expect(within(figures()).getByText('voturi în plen în aceeași zi')).toBeInTheDocument()

    day.value = dayRead({}, { figure: undefined })
    rerender(<ParliamentStenogramReaderPage sessionKey="canon:s1" search={{}} />)
    expect(within(figures()).queryByText(/voturi în plen/)).toBeNull()
    expect(within(figures()).queryByText('0')).toBeNull()
    expect(screen.getByText(/Nu avem voturi pentru această zi/)).toBeInTheDocument()
  })

  it('offers the source, copy and a print named for what is on screen', () => {
    mockTranscript()
    renderReader()
    expect(screen.getByRole('link', { name: /Vezi în stenograma oficială \(cdep\.ro\)/ })).toHaveAttribute('href', 'https://cdep.ro/steno/1')
    expect(screen.getByRole('button', { name: 'Copiază linkul acestei ședințe' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Printează stenograma' })).toBeInTheDocument()
  })

  it('draws the course of the sitting as jumps to its notes', async () => {
    mockTranscript()
    renderReader()
    await userEvent.click(screen.getByRole('button', { name: /10\.00 începutul ședinței/ }))
    expect(document.getElementById(segmentDomId(0))).toHaveFocus()
  })
})

describe('the way back and the links keep the language only', () => {
  it('reads „Acasă / Parlament / Stenograme" inside the head, with no fourth item', () => {
    router.search = { lang: 'en', vorbitori: ['Ion Popescu'], interventie: 'canon:sp:1' }
    mockTranscript()
    renderReader()
    const line = screen.getByRole('navigation', { name: 'Ești aici' })
    expect(within(line).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/?lang=en', '/parlament?lang=en', '/parlament/stenograme?lang=en'])
    expect(line.querySelector('[aria-current="page"]')).toBeNull()
    expect(screen.queryByRole('link', { name: /Toate stenogramele/ })).toBeNull()
  })

  it('links every turn to its permanent address, and a plain click highlights it in place', async () => {
    router.search = { lang: 'en' }
    mockTranscript()
    renderReader()
    const links = screen.getAllByRole('link', { name: /^Linkul intervenției: / })
    expect(links).toHaveLength(5)
    // Named by the speaker, so a list of links is not five identical names.
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Linkul intervenției: Ion Popescu',
      'Linkul intervenției: Maria Ionescu',
      'Linkul intervenției: Alexandru Nazare',
      'Linkul intervenției: Alexandru Nazare – ministrul finanțelor',
      'Linkul intervenției: Ion Popescu',
    ])
    // A plain click stays on the page: hovering must not run the speech page's loader.
    for (const link of links) expect(link).toHaveAttribute('data-preload', 'false')
    expect(links[0]).toHaveAttribute('href', '/parlament/stenograme/canon:sp:1?lang=en')
    await userEvent.click(links[1]!)
    expect(lastSearch()).toEqual({ interventie: 'canon:sp:2', lang: 'en' })
  })

  it('links a resolved speaker to the member and leaves a guest plain', () => {
    mockTranscript()
    renderReader()
    const reading = screen.getByRole('region', { name: 'Textul ședinței' })
    expect(within(reading).getAllByRole('link', { name: 'Ion Popescu' })[0]).toHaveAttribute('href', '/parlament/membri/2:2024:1/interventii')
    expect(within(reading).queryByRole('link', { name: 'Alexandru Nazare' })).toBeNull()
    expect(within(reading).getAllByText('invitat').length).toBeGreaterThan(0)
  })

  it('links the neighbouring sittings the API served by their key, with the language', () => {
    router.search = { lang: 'en', vorbitori: ['Ion Popescu'] }
    const ref = (sessionKey: string, sessionDate: string) => ({ sessionKey, chamber: 'camera_deputatilor', sessionDate, availability: 'COMPLETE' as const, sourceUrl: 'https://cdep.ro/x', sourceUrlKind: 'exact' })
    mockTranscript({}, SEGMENTS, { previous: ref('canon:s0', '2026-05-12'), next: ref('canon:s2', '2026-05-14') })
    renderReader()
    const nav = screen.getByRole('navigation', { name: 'Navigare între ședințe' })
    expect(within(nav).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/parlament/stenograme/sedinte/canon:s0?lang=en', '/parlament/stenograme/sedinte/canon:s2?lang=en'])
  })
})

describe('the transcript', () => {
  it('renders every block in the printed order, paragraphs as paragraphs', () => {
    mockTranscript()
    renderReader()
    const ids = [...document.querySelectorAll('[id^="stenogram-block-"]')].map((node) => node.id)
    expect(ids).toEqual(SEGMENTS.map((block) => segmentDomId(block.position)))
    for (const block of SEGMENTS) expect(document.getElementById(segmentDomId(block.position))).not.toBeNull()
    expect(screen.getByText('Al doilea paragraf.').tagName).toBe('P')
  })

  it('says „a condus ședința" once, on the chair’s first turn', () => {
    mockTranscript()
    renderReader()
    expect(screen.getAllByText(/a condus ședința/)).toHaveLength(1)
    expect(within(document.getElementById(segmentDomId(1))!).getByText(/a condus ședința/)).toBeInTheDocument()
  })

  it('draws a pause as a rule, and the start note with its printed time', () => {
    mockTranscript()
    renderReader()
    expect(within(document.getElementById(segmentDomId(3))!).getByText('După pauză')).toBeInTheDocument()
    expect(within(document.getElementById(segmentDomId(0))!).getByText('10.00')).toBeInTheDocument()
  })

  it('shows who took the chair after a pause, not only to a screen reader', () => {
    mockTranscript()
    renderReader()
    const pause = document.getElementById(segmentDomId(3))!
    const presiding = within(pause).getByText('(Lucrările continuă.)')
    expect(presiding.closest('.sr-only')).toBeNull()
  })

  it('keeps long sittings cheap and print whole: content-visibility on screen, off on paper', () => {
    mockTranscript()
    renderReader()
    const block = document.getElementById(segmentDomId(2))!
    expect(block.className).toContain('[content-visibility:auto]')
    expect(block.className).toContain('print:[content-visibility:visible]')
    expect(block.style.containIntrinsicSize).toMatch(/^auto \d+px$/)
  })
})

describe('the highlighted contribution keeps its context', () => {
  it('marks the requested turn, leaves the rest of the debate, and scrolls and focuses it', () => {
    mockTranscript()
    renderReader({ interventie: 'canon:sp:2' })
    const block = document.getElementById(segmentDomId(2))!
    expect(block).toHaveAttribute('aria-current', 'true')
    expect(within(block).getByText('Intervenția din link')).toBeInTheDocument()
    expect(document.querySelectorAll('[aria-current="true"]')).toHaveLength(1)
    expect(screen.getByText('Mulțumesc.')).toBeInTheDocument()
    expect(block).toHaveFocus()
  })

  it('resolves a LEGACY key through the server’s redirect map', () => {
    mockTranscript()
    useParliamentSpeechContext.mockReturnValue({ ...idleQuery, data: { session: { sessionKey: 'canon:s1' }, segment: SEGMENTS[4], redirect: { canonicalSpeechKey: 'canon:sp:4' } } })
    renderReader({ interventie: 'legacy:99' })
    expect(useParliamentSpeechContext).toHaveBeenCalledWith('legacy:99')
    expect(document.getElementById(segmentDomId(4))).toHaveAttribute('aria-current', 'true')
  })

  it('says so, and still renders the whole sitting, when the link cannot be placed', () => {
    mockTranscript()
    renderReader({ interventie: 'canon:sp:nowhere' })
    expect(screen.getByText(/Nu am putut localiza intervenția din link/)).toBeInTheDocument()
    expect(screen.getByText('Mulțumesc.')).toBeInTheDocument()
  })
})

describe('„Cine a vorbit" is the speaker filter', () => {
  it('lists the chairs apart, then the speakers by turns, each person once', () => {
    mockTranscript()
    renderReader()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    expect(within(panel).getByText('Au condus ședința')).toBeInTheDocument()
    const rows = within(panel).getAllByRole('button', { pressed: false })
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringMatching(/^Ion Popescu/), expect.stringMatching(/^Alexandru Nazare/), expect.stringMatching(/^Maria Ionescu/)])
    expect(within(panel).getByText(/3 vorbitori, 5 luări de cuvânt/)).toBeInTheDocument()
  })

  it('shows today’s group, and keeps the group line’s room while the roster is read', () => {
    mockTranscript()
    day.value = dayRead({ groupOf: new Map([['2:2024:2', 'PSD']]) })
    renderReader()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    expect(within(panel).getByText('PSD')).toBeInTheDocument()
    expect(within(panel).getByText(/Grupul este cel de azi al mandatului/)).toBeInTheDocument()
    expect(within(document.getElementById(segmentDomId(2))!).getByText('PSD')).toBeInTheDocument()
    // The note that says so is on the panel, which is not printed: nor is the group beside a name.
    expect(within(document.getElementById(segmentDomId(2))!).getByText('PSD').className).toContain('print:hidden')
  })

  it('writes a checked person to `vorbitori`, every printed name of theirs, with the language and nothing else', async () => {
    router.search = { lang: 'en', junk: '1' }
    mockTranscript()
    renderReader()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    await userEvent.click(within(panel).getByRole('button', { name: /^Alexandru Nazare/ }))
    expect(lastSearch()).toEqual({ vorbitori: ['Alexandru Nazare', 'Alexandru Nazare – ministrul finanțelor'], lang: 'en' })
    expect(navigate.mock.lastCall?.[0]).toMatchObject({ to: '/parlament/stenograme/sedinte/$sessionKey', params: { sessionKey: 'canon:s1' }, replace: true, resetScroll: false })
  })

  it('reads only the chosen turns, says it is an excerpt, counted against the whole, and prints as one', () => {
    mockTranscript()
    renderReader({ vorbitori: ['Maria Ionescu'] })
    expect(screen.getByText(/Susțin proiectul/)).toBeInTheDocument()
    expect(screen.queryByText('Mulțumesc.')).toBeNull()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    expect(within(panel).getByRole('button', { name: /^Maria Ionescu/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Printează extrasul filtrat' })).toBeInTheDocument()
    expect(screen.getByText(/Extras filtrat/)).toBeInTheDocument()
    expect(document.body.textContent).toMatch(/Se afișează 1 din 5 luări de cuvânt/)
  })

  it('keeps the way back to the whole sitting in place, shown only under a filter', async () => {
    mockTranscript()
    const { unmount } = renderReader()
    const hidden = screen.getByText('Arată ședința', { selector: 'button' })
    expect(hidden.className).toContain('invisible')
    unmount()
    renderReader({ vorbitori: ['Maria Ionescu'], interventie: 'canon:sp:2' })
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    await userEvent.click(within(panel).getByRole('button', { name: 'Arată ședința' }))
    expect(lastSearch()).toEqual({ interventie: 'canon:sp:2' })
  })

  it('drops a linked turn the new selection hides, and keeps an unresolved legacy link', async () => {
    mockTranscript()
    const { unmount } = renderReader({ interventie: 'canon:sp:2' })
    let panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    await userEvent.click(within(panel).getByRole('button', { name: /^Ion Popescu/ }))
    expect(lastSearch()).toEqual({ vorbitori: ['Ion Popescu'] })
    unmount()
    renderReader({ interventie: 'legacy:1' })
    panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    await userEvent.click(within(panel).getByRole('button', { name: /^Ion Popescu/ }))
    expect(lastSearch()).toEqual({ interventie: 'legacy:1', vorbitori: ['Ion Popescu'] })
  })

  it('a jump to a note the excerpt hides brings the whole sitting back', async () => {
    mockTranscript()
    renderReader({ vorbitori: ['Maria Ionescu'] })
    await userEvent.click(screen.getByRole('button', { name: /pauză/ }))
    expect(lastSearch()).toEqual({})
  })

  it('a jump lands where it was asked, even when clearing the filter brings the linked turn back', async () => {
    mockTranscript()
    // The linked turn (Ion Popescu's) is hidden by the filter; the reader jumps to the pause.
    const { rerender } = renderReader({ interventie: 'canon:sp:1', vorbitori: ['Maria Ionescu'] })
    await userEvent.click(screen.getByRole('button', { name: /pauză/ }))
    expect(lastSearch()).toEqual({ interventie: 'canon:sp:1' })
    // The address is written: the filter is gone and the linked turn is visible again, in the same commit.
    rerender(<ParliamentStenogramReaderPage sessionKey="canon:s1" search={{ interventie: 'canon:sp:1' }} />)
    expect(document.getElementById(segmentDomId(3))).toHaveFocus()
  })

  it('the speaker panel comes before the text in the reading order', () => {
    mockTranscript()
    renderReader()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    const text = screen.getByRole('region', { name: 'Textul ședinței' })
    expect(panel.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('closing the long list clears its search, so no hidden words keep narrowing it', async () => {
    const many = Array.from({ length: 18 }, (_, index) =>
      segment(index + 1, 'SPEECH', `Intervenția ${String(index + 1)}.`, { speakerName: `Vorbitor Număr${String(index + 1)}`, speechKey: `canon:many:${String(index + 1)}` }),
    )
    mockTranscript({}, [SEGMENTS[0]!, ...many])
    renderReader()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    await userEvent.click(within(panel).getByRole('button', { name: 'Toți vorbitorii' }))
    await userEvent.type(within(panel).getByRole('searchbox', { name: 'Caută un vorbitor' }), 'Număr17')
    expect(within(panel).getAllByRole('button', { pressed: false })).toHaveLength(1)
    await userEvent.click(within(panel).getByRole('button', { name: 'Mai puțini' }))
    expect(within(panel).queryByRole('searchbox')).toBeNull()
    expect(within(panel).getAllByRole('button', { pressed: false }).length).toBeGreaterThan(1)
    await userEvent.click(within(panel).getByRole('button', { name: 'Toți vorbitorii' }))
    expect(within(panel).getByRole('searchbox', { name: 'Caută un vorbitor' })).toHaveValue('')
  })

  it('a failed roster read gives no reason for the missing groups', () => {
    mockTranscript()
    day.value = dayRead({ groupsError: true })
    renderReader()
    const panel = screen.getByRole('complementary', { name: 'Cine a vorbit' })
    expect(within(panel).queryByText(/Fără grupuri/)).toBeNull()
    expect(within(panel).queryByText(/Grupul este cel de azi/)).toBeNull()
  })
})

describe('the day card: the plan and the votes, labelled as the same day', () => {
  it('lists the transcript’s printed points as jumps', async () => {
    mockTranscript({}, [segment(0, 'AGENDA_HEADING', 'Punctul 1 — bugetul sănătății'), ...SEGMENTS.slice(1).map((block) => ({ ...block, position: block.position + 10 }))])
    renderReader()
    const card = document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card).getByRole('heading', { name: 'Punctele din stenogramă' })).toBeInTheDocument()
    await userEvent.click(within(card).getByRole('button', { name: /Punctul 1/ }))
    expect(document.getElementById(segmentDomId(0))).toHaveFocus()
  })

  it('labels the Chamber’s published plan as a plan, never as what was debated', () => {
    mockTranscript()
    day.value = dayRead({ plannedAgenda: { agendaKey: 'a1', days: ['2026-05-13'], itemCount: 12, link: 'candidate' }, agendaPoints: null })
    renderReader()
    const card = document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card).getByText(/nu spune ce s-a dezbătut în această ședință/)).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Ordinea de zi · 12/ })).toHaveAttribute('href', '/parlament/agenda/a1')
  })

  it('a failed plan read says so with a retry, never „no agenda published"', async () => {
    mockTranscript()
    const retryAgenda = vi.fn()
    day.value = dayRead({ agendaError: true, retryAgenda })
    renderReader()
    const card = document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card).queryByText(/nu avem o ordine de zi publicată/)).toBeNull()
    await userEvent.click(within(card).getByRole('button', { name: 'Încearcă din nou' }))
    expect(retryAgenda).toHaveBeenCalledOnce()
  })

  it('a failed points read offers a retry instead of an endless skeleton', () => {
    mockTranscript()
    day.value = dayRead({ plannedAgenda: { agendaKey: 'a1', days: ['2026-05-13'], itemCount: 12, link: 'candidate' }, agendaPoints: undefined, agendaPointsError: true })
    renderReader()
    const card = document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card).getByRole('alert')).toHaveTextContent('Cifrele nu s-au încărcat.')
    expect(card.querySelector('[class*="animate-pulse"]')).toBeNull()
  })

  it('counts „all the day’s votes" only when the register counted them', () => {
    const vote = (id: string) => ({ voteId: id, chamber: 'camera', title: `Vot ${id}` }) as never
    const list = [vote('1'), vote('2'), vote('3'), vote('4')]
    mockTranscript()
    day.value = dayRead({}, { list, complete: false, figure: undefined })
    const { rerender } = renderReader()
    const card = () => document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card()).getByRole('link', { name: 'Toate voturile zilei' })).toBeInTheDocument()

    day.value = dayRead({}, { list, complete: false, figure: 60 })
    rerender(<ParliamentStenogramReaderPage sessionKey="canon:s1" search={{}} />)
    expect(within(card()).getByRole('link', { name: 'Toate cele 60 de voturi ale zilei' })).toBeInTheDocument()

    day.value = dayRead({}, { list: list.slice(0, 3), complete: true, figure: 3 })
    rerender(<ParliamentStenogramReaderPage sessionKey="canon:s1" search={{}} />)
    expect(within(card()).queryByRole('link', { name: /voturile zilei|voturi ale zilei/ })).toBeNull()
  })

  it.each([undefined, 10, 60])('calls a Senate day’s votes the day’s votes, without „all" or a number (counted: %s)', (figure) => {
    const list = ['1', '2', '3', '4'].map((id) => ({ voteId: id, chamber: 'senat', title: `Vot ${id}` }) as never)
    mockTranscript({ chamber: 'senat' })
    day.value = dayRead({ voteChamber: 'senat' }, { list, complete: false, figure })
    renderReader()
    const card = document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card).getByRole('link', { name: 'Voturile zilei' })).toHaveAttribute('href', expect.stringMatching(/^\/parlament\/voturi\?chamber=senat&from=2026-05-13&to=2026-05-13/u))
    expect(card).not.toHaveTextContent(/Toate/u)
  })

  it('says the votes are the same day’s and chamber’s, not linked to the transcript', () => {
    mockTranscript()
    renderReader()
    const card = document.querySelector<HTMLElement>('[data-sitting-day]')!
    expect(within(card).getByText('Aceeași zi și aceeași cameră; sursa nu leagă voturile de stenogramă.')).toBeInTheDocument()
  })
})

describe('states, in the same frame', () => {
  it('loading: the way-back line and the shapes, no h1', () => {
    useParliamentTranscript.mockReturnValue({ ...idleQuery, isPending: true, isLoading: true })
    renderReader()
    expect(screen.getByLabelText('Se încarcă stenograma ședinței')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Ești aici' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('source only: names the held sitting as the one h1 and hands over its source', () => {
    useParliamentTranscript.mockReturnValue({
      ...idleQuery,
      isError: true,
      error: new ParliamentStenogramFailureError({
        kind: 'transcript_unavailable',
        reason: 'source_only',
        sessionKey: 'canon:s1',
        session: { sessionKey: 'canon:s1', chamber: 'comun', sessionDate: '2005-11-24', title: 'Şedinţele comune', availability: 'SOURCE_ONLY', sourceUrl: 'https://cdep.ro/steno/5994', sourceUrlKind: 'exact' },
        message: 'blank capture',
        retryable: false,
      }),
    })
    renderReader()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Ședința comună a Camerei Deputaților și Senatului din 24 November 2005' })).toBeInTheDocument()
    expect(screen.getByText(/Ședința există, dar textul nu este servit aici/)).toBeInTheDocument()
    expect(screen.getByText('Doar linkul oficial')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /cdep\.ro/ })).toHaveAttribute('href', 'https://cdep.ro/steno/5994')
    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Toate stenogramele/ })).toBeNull()
  })

  it('not found: the notice is the page and its title the one h1, with no retry', () => {
    useParliamentTranscript.mockReturnValue({ ...idleQuery, isError: true, error: new ParliamentStenogramFailureError({ kind: 'not_found', message: 'no such sitting', retryable: false }) })
    renderReader()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Nu am găsit această ședință' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Ești aici' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
  })

  it('a failed read is retryable and never claims the sitting is missing', async () => {
    const refetch = vi.fn()
    useParliamentTranscript.mockReturnValue({ ...idleQuery, isError: true, error: new GraphQLRequestError('GraphQL request failed: fetch failed'), refetch })
    renderReader()
    expect(screen.getByText(/Nu am putut contacta serverul/)).toBeInTheDocument()
    expect(screen.queryByText(/Nu am găsit această ședință/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Reîncearcă/ }))
    expect(refetch).toHaveBeenCalled()
  })

  it('the route’s 404 stands in the same frame, with one h1', () => {
    render(<StenogramSittingNotFoundPage />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Nu am găsit această ședință' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: 'Ești aici' })).getAllByRole('link')).toHaveLength(3)
  })

  it('every state fills the screen at least', () => {
    useParliamentTranscript.mockReturnValue({ ...idleQuery, isPending: true })
    const { container } = renderReader()
    expect((container.firstElementChild as HTMLElement).className).toContain('min-h-dvh')
  })
})

describe('print', () => {
  it('prints the document: the panels, actions and way back are screen-only, the source URL is printed', () => {
    mockTranscript()
    renderReader()
    expect(screen.getByRole('complementary', { name: 'Cine a vorbit' }).className).toContain('print:hidden')
    expect(document.querySelector('[data-sitting-day]')!.className).toContain('print:hidden')
    expect(document.querySelector('[data-sitting-figures]')!.className).toContain('print:hidden')
    expect(screen.getByRole('navigation', { name: 'Ești aici' }).parentElement!.className).toContain('print:hidden')
    const url = within(document.querySelector<HTMLElement>('[data-sitting-provenance]')!).getByText('https://cdep.ro/steno/1')
    expect(url.className).toContain('print:block')
  })
})

/** The way back to the top (owner, 10 Dec 2026): read from the window's scroll on mount, so the position is set first. */
function renderScrolled(draw: () => void) {
  Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value: 2000 })
  try {
    draw()
  } finally {
    Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value: 0 })
  }
}

describe('the way back to the top', () => {
  it('floats in the corner in place of the button at the end of the text, and leads to the sitting’s name', () => {
    mockTranscript()
    renderScrolled(() => {
      renderReader()
    })
    expect(screen.getByRole('button', { name: 'Înapoi sus' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Înapoi la începutul stenogramei' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: NAME })).toHaveAttribute('tabindex', '-1')
  })
})

it('does not highlight a redirect without a public segment or promise full text in an excerpt', () => {
  mockTranscript()
  useParliamentSpeechContext.mockReturnValue({ ...idleQuery, data: { session: { sessionKey: 'canon:s1' }, segment: null, redirect: { canonicalSpeechKey: 'canon:sp:4' } } })
  renderReader({ interventie: 'legacy:99', vorbitori: ['Alexandru Nazare'] })
  expect(document.getElementById(segmentDomId(4))).not.toHaveAttribute('aria-current')
  expect(screen.getByText(/Nu am putut localiza/)).not.toHaveTextContent('Textul integral')
  expect(screen.getByText(/Extras cu intervențiile/)).toBeInTheDocument()
})

it('says „the full text" at the foot of a whole sitting, not of an excerpt', () => {
  mockTranscript()
  const whole = renderReader()
  expect(document.querySelector('[data-sitting-provenance]')).toHaveTextContent('Textul integral al ședinței')
  whole.unmount()
  renderReader({ vorbitori: ['Alexandru Nazare'] })
  expect(document.querySelector('[data-sitting-provenance]')).not.toHaveTextContent('Textul integral')
  expect(document.querySelector('[data-sitting-provenance]')).toHaveTextContent('Sursă')
})

it('qualifies partial text and never claims a missing plan without a date', () => {
  mockTranscript({ availability: 'PARTIAL', sessionDate: undefined })
  renderReader()
  expect(screen.getByText(/Transcriere parțială, în ordinea/)).toBeInTheDocument()
  expect(screen.getByText(/Fără data ședinței/)).toBeInTheDocument()
})

it('says the Senate agenda is not read before it mentions a missing date', () => {
  mockTranscript({ chamber: 'senat', sessionDate: undefined })
  renderReader()
  expect(screen.getByText(/Ordinea de zi a Senatului nu este preluată/)).toBeInTheDocument()
  expect(screen.queryByText(/Fără data ședinței/)).toBeNull()
})

describe('what the page promises of the text', () => {
  const provenance = () => document.querySelector<HTMLElement>('[data-sitting-provenance]')!

  it('calls a Senate text the text, with nothing about how much of it there is', () => {
    mockTranscript({ chamber: 'senat' })
    renderReader()
    expect(screen.getByText('Textul, în ordinea din stenograma oficială. Fiecare intervenție are linkul ei.')).toBeInTheDocument()
    expect(within(provenance()).getByText('Textul ședinței, în ordinea din stenograma oficială.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/integral|complet|toată ședința/iu)
  })

  it('offers the way back from an excerpt of a Senate text without calling the rest whole', () => {
    mockTranscript({ chamber: 'senat' })
    renderReader({ vorbitori: ['Ion Popescu'] })
    expect(screen.getByRole('button', { name: 'Arată stenograma' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Arată ședința' })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/Textul (integral|complet)|toată ședința/iu)
  })

  it.each(['camera_deputatilor', 'comun'])('keeps the promise for %s', (chamber) => {
    mockTranscript({ chamber })
    renderReader()
    expect(screen.getByText('Textul integral, în ordinea din stenograma oficială. Fiecare intervenție are linkul ei.')).toBeInTheDocument()
    expect(within(provenance()).getByText('Textul integral al ședinței, în ordinea din stenograma oficială.')).toBeInTheDocument()
  })
})
