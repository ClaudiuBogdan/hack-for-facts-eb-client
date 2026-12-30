import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { contest as contestOf, event as eventOf, result as resultOf } from '@/features/elections/test/catalog-fixtures'
import { indexedLinks } from '@/test/route-head'

const { readContestForSsr, contestOptions, resultOptions, eventOptions, notFoundError } = vi.hoisted(() => ({
  readContestForSsr: vi.fn(),
  contestOptions: vi.fn((key: string) => ({ queryKey: ['contest', key] })),
  resultOptions: vi.fn((contest: { readonly contestKey: string }) => ({ queryKey: ['result', contest.contestKey] })),
  eventOptions: vi.fn((key: string) => ({ queryKey: ['event', key] })),
  notFoundError: new Error('not-found'),
}))

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: Record<string, unknown>) => options, notFound: () => notFoundError }))
vi.mock('@/features/elections/api/elections-catalog-ssr', () => ({ readElectionContestForSsr: readContestForSsr }))
vi.mock('@/features/elections/hooks/use-elections-catalog', () => ({
  electionContestQueryOptions: contestOptions,
  electionResultQueryOptions: resultOptions,
  electionEventQueryOptions: eventOptions,
}))
// The request: a loader marks a page it could not read as a 503 (`markRecordUnread`).
const setResponseStatus = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus }))
vi.mock('@/config/env', () => ({ getSiteUrl: () => 'https://transparenta.eu' }))
vi.mock('@/lib/i18n', () => ({ translatorFor: () => ({ _: (descriptor: unknown) => String(descriptor) }) }))

const { Route } = await import('./$contestKey')

interface QueryClientStub {
  readonly fetchQuery: ReturnType<typeof vi.fn>
  readonly prefetchQuery: ReturnType<typeof vi.fn>
  readonly getQueryData: ReturnType<typeof vi.fn>
}
type LoaderInput = {
  readonly context: { readonly queryClient: QueryClientStub }
  readonly params: { readonly contestKey: string }
  readonly abortController: AbortController
}
const route = Route as unknown as {
  readonly validateSearch: (search:Record<string,unknown>) => Record<string,unknown>
  readonly loader: (input: LoaderInput) => Promise<Record<string, unknown>>
  readonly headers: () => Record<string, string>
  readonly head: (input: {
    readonly params: { readonly contestKey: string }
    readonly loaderData?: Record<string, unknown>
    readonly match: { readonly context: { readonly locale: string; readonly queryClient: QueryClientStub } }
  }) => ContestHead
}
type ContestHead = { readonly meta: readonly Record<string, string>[]; readonly links: readonly Record<string, string>[]; readonly scripts?: readonly { readonly children: string }[] }
/** The page's own name in its breadcrumb. */
const crumbOf = ({ scripts = [] }: ContestHead): string | undefined => {
  const { itemListElement } = JSON.parse(scripts[0]!.children) as { itemListElement: { name: string }[] }
  return itemListElement[itemListElement.length - 1]?.name
}

const queryClient = (data?: unknown, contest: unknown = null): QueryClientStub => ({
  fetchQuery: vi.fn(() => Promise.resolve(contest)),
  prefetchQuery: vi.fn(() => Promise.resolve()),
  getQueryData: vi.fn(() => data),
})
const input = (contestKey: string, client = queryClient()): LoaderInput => ({ context: { queryClient: client }, params: { contestKey }, abortController: new AbortController() })

async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const CONTEST = contestOf()
const KEY = CONTEST.contestKey
const RESULT = resultOf()
const EVENT = eventOf()

beforeEach(() => {
  readContestForSsr.mockReset()
  for (const mock of [contestOptions, resultOptions, eventOptions]) mock.mockClear()
})

describe('/alegeri/contest/$contestKey', () => {
  it('keeps a valid reporting area and drops unrelated parameters', () => {
    expect(route.validateSearch({loc:'uat:95499',tab:'ignored'})).toEqual({loc:'uat:95499'})
    expect(route.validateSearch({ loc: 'a bad code' })).toStrictEqual({ loc: undefined })
  })

  it('in the browser, starts the contest’s read, then its figures and event, and returns at once', async () => {
    const client = queryClient(undefined, CONTEST)
    await expect(route.loader(input(KEY, client))).resolves.toEqual({ contestKey: KEY })
    expect(client.fetchQuery).toHaveBeenCalledWith({ queryKey: ['contest', KEY] })
    await vi.waitFor(() => expect(client.prefetchQuery).toHaveBeenCalledTimes(2))
    expect(client.prefetchQuery.mock.calls.map(([options]) => options)).toEqual([{ queryKey: ['result', KEY] }, { queryKey: ['event', 'ro:local:2024'] }])
  })

  it('reads the contest, its figures and its event while server-rendering, and answers a missing contest with a 404', async () => {
    readContestForSsr.mockResolvedValueOnce({ contest: CONTEST, result: RESULT, event: EVENT }).mockResolvedValueOnce({ contest: null })
    const loaderInput = input(KEY)
    await expect(asServerRender(() => route.loader(loaderInput))).resolves.toEqual({ contestKey: KEY, contest: CONTEST, result: RESULT, event: EVENT })
    expect(readContestForSsr).toHaveBeenCalledWith(KEY, loaderInput.abortController.signal)
    await expect(asServerRender(() => route.loader(input('missing')))).rejects.toBe(notFoundError)
  })

  it('keeps a place without figures as null, and answers a failed contest read with a 503 the page reads again', async () => {
    readContestForSsr.mockResolvedValueOnce({ contest: CONTEST, result: null }).mockResolvedValueOnce({})
    await expect(asServerRender(() => route.loader(input(KEY)))).resolves.toEqual({ contestKey: KEY, contest: CONTEST, result: null })
    const unread = await asServerRender(() => route.loader(input(KEY)))
    expect(unread).toEqual({ contestKey: KEY, recordUnread: true })
    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503)
    expect(route.head({ params: { contestKey: KEY }, loaderData: unread, match: { context: { locale: 'ro', queryClient: queryClient() } } })).toEqual({})
  })

  it('answers a key the API could never hold with a 404, reading nothing', async () => {
    const client = queryClient()
    await expect(route.loader(input('bad\u0000key', client))).rejects.toBe(notFoundError)
    expect(client.fetchQuery).not.toHaveBeenCalled()
    expect(readContestForSsr).not.toHaveBeenCalled()
  })

  it('is never cached, by the browser or the CDN', () => {
    expect(route.headers()).toEqual({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
  })

  it('names the contest by its place and office, canonical on its encoded key', () => {
    const head = route.head({ params: { contestKey: KEY }, loaderData: { contest: CONTEST }, match: { context: { locale: 'ro', queryClient: queryClient() } } })
    // The ballot day tells two years of one office in one place apart (GSC-001 A6).
    expect(head.meta[0]).toEqual({ title: 'VICTORIA (IAȘI) · Primar · 9 iunie 2024 — Alegeri — Transparenta.eu' })
    expect(head.links).toEqual(indexedLinks(`https://transparenta.eu/alegeri/contest/${encodeURIComponent(KEY)}`))
    expect(crumbOf(head)).toBe('Victoria (Iași) · Primar')
    const county = { ...CONTEST, office: 'chamber', jurisdiction: { ...CONTEST.jurisdiction, name: 'VRANCEA', placeType: 'county', placeKey: 'county:VN', countyCode: 'VN', countyName: 'VRANCEA' } }
    expect(crumbOf(route.head({ params: { contestKey: KEY }, loaderData: { contest: county }, match: { context: { locale: 'ro', queryClient: queryClient() } } }))).toBe('Județul Vrancea · Camera Deputaților')
    const pending = route.head({ params: { contestKey: KEY }, match: { context: { locale: 'ro', queryClient: queryClient() } } })
    expect(pending.meta[0]).toEqual({ title: `Scrutinul ${KEY} — Alegeri — Transparenta.eu` })
  })
})

describe('what the page of a contest says of itself', () => {
  const describedIn = (locale: string, extra: Parameters<typeof contestOf>[0]) =>
    route.head({ params: { contestKey: KEY }, loaderData: { contest: contestOf(extra) }, match: { context: { locale, queryClient: queryClient() } } }).meta.find(({ name }) => name === 'description')?.['content']

  it.each(['mayor', 'general_mayor', 'county_council_president', 'president'])('the votes of the candidates, for the one seat of %s', (office) => {
    for (const locale of ['ro', 'en']) {
      expect(describedIn(locale, { office })).toMatch(/^Scrutinul pentru funcția .* în VICTORIA \(IAȘI\): voturile candidaților și prezența la vot, unde sunt publicate\.$/u)
    }
  })

  it('promises no figure where the result or the contest itself is not there', () => {
    // No result, one not read in time, or one with mandates alone: the page then has no votes to show.
    for (const result of [{ result: null }, {}]) {
      const head = route.head({ params: { contestKey: KEY }, loaderData: { contest: contestOf({ office: 'mayor' }), ...result }, match: { context: { locale: 'ro', queryClient: queryClient() } } })
      expect(head.meta.find(({ name }) => name === 'description')?.['content']).toMatch(/, unde sunt publicate\.$/u)
    }
    const pending = route.head({ params: { contestKey: KEY }, match: { context: { locale: 'ro', queryClient: queryClient() } } })
    expect(pending.meta.find(({ name }) => name === 'description')?.['content']).toBe('Un scrutin dintr-o alegere: voturile și prezența la vot, unde sunt publicate.')
  })

  it('has its sentences in English in the catalogue: the test build translates nothing', () => {
    const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    for (const [source, english] of [
      ['Scrutinul pentru funcția {office} în {place}: voturile candidaților și prezența la vot, unde sunt publicate.', "The contest for {office} in {place}: candidates' votes and turnout, where published."],
      ['Scrutinul pentru funcția {office} în {place}: voturile partidelor și prezența la vot, unde sunt publicate.', "The contest for {office} in {place}: parties' votes and turnout, where published."],
    ]) expect(catalog).toContain(`msgid "${source}"\nmsgstr "${english}"\n`)
  })

  it('the votes of the parties, for the seats of a council, and a referendum’s own question', () => {
    expect(describedIn('ro', { office: 'local_council' })).toMatch(/: voturile partidelor și prezența la vot, unde sunt publicate\.$/u)
    expect(describedIn('ro', { office: 'referendum:q1', ballotQuestion: 'Sunteți de acord?' })).toBe('Sunteți de acord?')
    // Its question not known: no parties are named.
    expect(describedIn('ro', { office: 'referendum:q1', ballotQuestion: null })).toBe('Un scrutin dintr-o alegere: voturile și prezența la vot, unde sunt publicate.')
  })
})

it.each([['bad', undefined], ['uat:95499', 'uat:95499'], ['%7B%7D', undefined]])('merges loc=%s over root passthrough', async (value, expected) => {
  const { createMemoryHistory, createRootRoute, createRoute, createRouter } = await vi.importActual<typeof import('@tanstack/react-router')>('@tanstack/react-router')
  const { globalSearchSchema } = await import('@/lib/global-search-schema')
  const root = createRootRoute({ validateSearch: globalSearchSchema })
  const contest = createRoute({
    getParentRoute: () => root, path: '/contest', validateSearch: route.validateSearch,
    loaderDeps: ({ search }) => search,
  })
  const router = createRouter({ routeTree: root.addChildren([contest]), history: createMemoryHistory({ initialEntries: ['/contest?loc=' + value] }) })
  await router.load()
  expect(router.state.matches[router.state.matches.length - 1]?.loaderDeps).toHaveProperty('loc', expected)
})
