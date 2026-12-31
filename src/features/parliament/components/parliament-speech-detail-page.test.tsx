import { render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import {
  ParliamentSpeechContextSchema,
  type ParliamentSpeechContext,
} from '@/schemas/parliament'

/**
 * The regression key from a real shared link. `/parlament/stenograme/<this>`
 * must keep resolving into the canonical sitting reader forever.
 */
const REGRESSION_LEGACY_KEY = 'cdep:cdep_stenogram:9043:9:718'

const navigate = vi.fn()
/** The address the page is read at: Romanian unless a test says otherwise. */
const router = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  // The page reads the reader's language from the address.
  useLocation: (options?: { select?: (location: { search: Record<string, unknown> }) => unknown }) =>
    options?.select ? options.select({ search: router.search }) : { search: router.search },
  Link: ({
    children,
    to,
    params,
    search,
  }: {
    children: ReactNode
    to: string
    params?: Record<string, string>
    search?:
      | Record<string, string>
      | ((previous: Record<string, unknown>) => Record<string, unknown>)
  }) => {
    const path = Object.entries(params ?? {}).reduce(
      (acc, [key, value]) => acc.replace(`$${key}`, value),
      to,
    )
    // A `search` function (the way-back line's) resolves against the address.
    const next = typeof search === 'function' ? search(router.search) : (search ?? {})
    const query = new URLSearchParams(
      Object.entries(next).map(([key, value]) => [key, String(value)]),
    ).toString()
    return <a href={query ? `${path}?${query}` : path}>{children}</a>
  },
}))

const useParliamentSpeechContext = vi.fn()
const useParliamentSpeechDetail = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentSpeechContext: (key: string) =>
    useParliamentSpeechContext(key) as unknown,
  useParliamentSpeechDetail: (key: string) =>
    useParliamentSpeechDetail(key) as unknown,
}))

const { ParliamentSpeechDetailPage } = await import(
  './parliament-speech-detail-page'
)

const idle = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn(),
}

function context(
  overrides: Partial<ParliamentSpeechContext> = {},
): ParliamentSpeechContext {
  return ParliamentSpeechContextSchema.parse({
    speechKey: REGRESSION_LEGACY_KEY,
    session: {
      sessionKey: 'canon:cdep:9043',
      chamber: 'camera_deputatilor',
      sessionDate: '2019-06-18',
      sessionDateSource: 'stenogram_title',
      title: 'Ședința Camerei Deputaților din 18 iunie 2019',
      sourceSystem: 'cdep_stenogram',
      availability: 'COMPLETE',
      sourceUrl: 'https://cdep.ro/steno/9043',
      sourceUrlKind: 'exact',
      segmentCount: 100,
      speechCount: 60,
      speakerCount: 20,
    },
    segment: null,
    previousContribution: null,
    nextContribution: null,
    redirect: null,
    ...overrides,
  })
}

beforeEach(() => {
  navigate.mockClear()
  router.search = {}
  useParliamentSpeechContext.mockReturnValue(idle)
  useParliamentSpeechDetail.mockReturnValue(idle)
})

describe('legacy speech links resolve into the canonical sitting reader', () => {
  it('an `exact_segment` mapping forwards WITH the highlight', async () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      data: context({
        // The server returns the proven block as the segment whenever its speech is public.
        segment: {
          segmentKey: 'canon:cdep:9043#718',
          sessionKey: 'canon:cdep:9043',
          position: 718,
          kind: 'SPEECH',
          text: 'Domnul deputat: ...',
          textChars: 19,
          speechKey: 'canon:cdep:9043:718',
          sourceUrl: 'https://cdep.ro/steno/9043#718',
          sourceUrlKind: 'exact',
        },
        redirect: {
          legacySpeechKey: REGRESSION_LEGACY_KEY,
          sessionKey: 'canon:cdep:9043',
          canonicalSpeechKey: 'canon:cdep:9043:718',
          canonicalSegmentKey: 'canon:cdep:9043#718',
          canonicalPosition: 718,
          mappingKind: 'exact_segment',
          matchMethod: 'cdep_sitting_ids',
        },
      }),
    })

    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '/parlament/stenograme/sedinte/$sessionKey',
          params: { sessionKey: 'canon:cdep:9043' },
          search: { interventie: 'canon:cdep:9043:718' },
          replace: true,
        }),
      ),
    )
  })

  it('a mapping whose speech the server withholds forwards with NO highlight and names no key (gsc-duplicates-20261207 review)', async () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      data: context({
        // A restricted canonical speech: the server drops the block, keeps the redirect row.
        segment: null,
        redirect: {
          legacySpeechKey: REGRESSION_LEGACY_KEY,
          sessionKey: 'canon:cdep:9043',
          canonicalSpeechKey: 'canon:cdep:9043:718',
          canonicalSegmentKey: 'canon:cdep:9043#718',
          canonicalPosition: 718,
          mappingKind: 'exact_segment',
          matchMethod: 'cdep_sitting_ids',
        },
      }),
    })

    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)

    expect(screen.getByText(/Deschidem stenograma, fără să evidențiem vreun pasaj\./u)).toBeInTheDocument()

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        expect.objectContaining({ params: { sessionKey: 'canon:cdep:9043' }, search: {}, replace: true }),
      ),
    )
  })

  it('a `session_only` mapping forwards with NO guessed highlight', async () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      data: context({
        // The DOMAIN shape: the mapper has already collapsed the GraphQL nulls,
        // so "no proven block" is an ABSENT pointer, not a null one.
        redirect: {
          legacySpeechKey: REGRESSION_LEGACY_KEY,
          sessionKey: 'canon:cdep:9043',
          mappingKind: 'session_only',
          matchMethod: 'cdep_sitting_ids',
        },
      }),
    })

    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        expect.objectContaining({ search: {} }),
      ),
    )
    // And the reader is told WHY there is no highlight.
    expect(
      screen.getByText(/nu am putut stabili care este intervenția/),
    ).toBeInTheDocument()
  })

  it('a canonical key forwards straight through', async () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      data: context({
        speechKey: 'canon:cdep:9043:718',
        segment: {
          segmentKey: 'canon:cdep:9043#718',
          sessionKey: 'canon:cdep:9043',
          position: 718,
          kind: 'SPEECH',
          text: 'Domnul deputat: ...',
          textChars: 19,
          speechKey: 'canon:cdep:9043:718',
          sourceUrl: 'https://cdep.ro/steno/9043#718',
          sourceUrlKind: 'exact',
        },
      }),
    })

    render(<ParliamentSpeechDetailPage speechKey="canon:cdep:9043:718" />)

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(
        expect.objectContaining({
          search: { interventie: 'canon:cdep:9043:718' },
        }),
      ),
    )
  })

  it('promises a redirect while a LEGACY key is resolving', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, isPending: true, isLoading: false })
    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    expect(
      screen.getByText(/Link vechi — căutăm intervenția în stenograma ședinței/),
    ).toBeInTheDocument()
  })
})

describe('the four states stay distinguishable on the legacy route', () => {
  it('a TRANSPORT failure is never rendered as "not found"', () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      isError: true,
      error: new GraphQLRequestError('GraphQL request failed: fetch failed'),
    })

    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    expect(screen.getByText(/Nu am putut contacta serverul/)).toBeInTheDocument()
    expect(screen.queryByText(/Nu am găsit această intervenție/)).toBeNull()
    // …and it is retryable.
    expect(screen.getByRole('button', { name: /Reîncearcă/ })).toBeInTheDocument()
  })

  it('a GRAPHQL error is reported as a refusal, and is retryable', () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      isError: true,
      error: new GraphQLRequestError('refused', {
        graphQLErrors: [
          { message: 'bad input', extensions: { code: 'INVALID_INPUT' } },
        ],
      }),
    })

    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    expect(
      screen.getByText(/Cererea a fost refuzată de server/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reîncearcă/ })).toBeInTheDocument()
  })

  it('a genuinely unknown key IS a not-found, with no retry', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, data: null })
    useParliamentSpeechDetail.mockReturnValue({ ...idle, data: null })

    render(<ParliamentSpeechDetailPage speechKey="cdep:nope:1" />)
    expect(screen.getByText(/Nu am găsit această intervenție/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reîncearcă/ })).toBeNull()
  })

  it('an unmapped-but-real turn renders standalone and says the context is missing', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, data: null })
    useParliamentSpeechDetail.mockReturnValue({
      ...idle,
      data: {
        speechKey: 'cdep:orphan:1',
        spokenAt: '2026-05-13',
        title: 'Intervenție privind bugetul',
        summary: 'Rezumat.',
        chamber: 'senat',
        sourceUrl: 'https://senat.ro/lista',
        sourceUrlKind: 'lossy_root',
        fullText: 'Textul complet al intervenției.',
        isCanonical: false,
      },
    })

    render(<ParliamentSpeechDetailPage speechKey="cdep:orphan:1" />)

    expect(screen.getByText('Intervenție privind bugetul')).toBeInTheDocument()
    expect(
      screen.getByText(/nu o putem arăta în contextul dezbaterii/),
    ).toBeInTheDocument()
    // The link names the site it opens.
    expect(screen.getByRole('link', { name: 'Deschide ședința la sursă (senat.ro)' })).toHaveAttribute('href', 'https://senat.ro/lista')
    // A lossy Senate link is labelled as a sitting root, never an exact anchor.
    expect(
      screen.getByText(/nu poziția exactă a acestei luări de cuvânt/),
    ).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not fetch the standalone turn while the context is still resolving', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, isPending: true, isLoading: false })
    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    // Disabled by passing an empty key — the sitting is the primary answer.
    expect(useParliamentSpeechDetail).toHaveBeenCalledWith('')
  })
})

/** The way back the record pages share, in place of the old Parliament head and tabs (owner, 10 Dec 2026). */
function wayBackLine(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Ești aici' })
}

function expectNoOldShell() {
  // The old head's h1 „Parlamentul / României", one word a line.
  expect(screen.queryByText('Parlamentul')).toBeNull()
  expect(screen.queryByText('României')).toBeNull()
  expect(screen.queryByRole('navigation', { name: 'Secțiuni Parlament' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Prezentare' })).toBeNull()
  expect(document.querySelector('main')).toBeNull()
}

const ORPHAN_TURN = {
  speechKey: 'cdep:orphan:1',
  spokenAt: '2026-05-13',
  title: 'Intervenție privind bugetul',
  summary: 'Rezumat.',
  chamber: 'senat',
  sourceUrl: 'https://senat.ro/lista',
  sourceUrlKind: 'lossy_root',
  fullText: 'Textul complet al intervenției.',
  isCanonical: false,
}

describe('the contribution page sits on the record pages’ way-back line', () => {
  it('a standalone turn: „… / Stenograme / Intervenție în plen", the language kept, one h1', () => {
    router.search = { lang: 'en', interventie: 'x' }
    useParliamentSpeechContext.mockReturnValue({ ...idle, data: null })
    useParliamentSpeechDetail.mockReturnValue({ ...idle, data: ORPHAN_TURN })
    render(<ParliamentSpeechDetailPage speechKey="cdep:orphan:1" />)

    const line = wayBackLine()
    expect(line.textContent).toBe('Acasă/Parlament/Stenograme/Intervenție în plen')
    expect(
      within(line)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Acasă', '/?lang=en'],
      ['Parlament', '/parlament?lang=en'],
      ['Stenograme', '/parlament/stenograme?lang=en'],
    ])
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('Intervenție privind bugetul')
    expectNoOldShell()
  })

  it('a resolving key: the line with a placeholder', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, isPending: true, isLoading: false })
    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    expect(within(wayBackLine()).getAllByRole('link')).toHaveLength(3)
    expect(within(wayBackLine()).getByText('Se încarcă')).toHaveClass('sr-only')
    expectNoOldShell()
  })

  it('a redirect in flight names the sitting it goes to', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, data: context() })
    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    expect(wayBackLine().textContent).toMatch(/^Acasă\/Parlament\/Stenograme\/[^/]*18[^/]*2019 · Camera$/)
    expectNoOldShell()
  })

  it('a failed read says „Eroare de încărcare", its notice the one h1', () => {
    useParliamentSpeechContext.mockReturnValue({
      ...idle,
      isError: true,
      error: new GraphQLRequestError('GraphQL request failed: fetch failed'),
    })
    render(<ParliamentSpeechDetailPage speechKey={REGRESSION_LEGACY_KEY} />)
    expect(wayBackLine().textContent).toBe('Acasă/Parlament/Stenograme/Eroare de încărcare')
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('Nu am putut contacta serverul')
    expectNoOldShell()
  })

  it('an unknown key says „Pagină negăsită", its notice the one h1', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, data: null })
    useParliamentSpeechDetail.mockReturnValue({ ...idle, data: null })
    render(<ParliamentSpeechDetailPage speechKey="cdep:nope:1" />)
    expect(wayBackLine().textContent).toBe('Acasă/Parlament/Stenograme/Pagină negăsită')
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('Nu am găsit această intervenție')
    expectNoOldShell()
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
  it('is mounted on a standalone turn (the stenogram record frame), and its h1 can take the focus', () => {
    useParliamentSpeechContext.mockReturnValue({ ...idle, data: null })
    useParliamentSpeechDetail.mockReturnValue({ ...idle, data: ORPHAN_TURN })
    renderScrolled(() => {
      render(<ParliamentSpeechDetailPage speechKey="cdep:orphan:1" />)
    })
    expect(screen.getByRole('button', { name: 'Înapoi sus' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('tabindex', '-1')
  })
})
