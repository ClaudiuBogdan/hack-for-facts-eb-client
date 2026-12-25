import { beforeEach, describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'

const { readAllEventsForSsr, readLocalMandatesForSsr, readPartyResultsForSsr, eventsOptions, mandatesOptions, partiesOptions } = vi.hoisted(() => ({
  readAllEventsForSsr: vi.fn(),
  readLocalMandatesForSsr: vi.fn(),
  readPartyResultsForSsr: vi.fn(),
  eventsOptions: vi.fn(() => ({ queryKey: ['elections-analytics', 'all-events'] })),
  mandatesOptions: vi.fn(() => ({ queryKey: ['elections-analytics', 'local-mandates'] })),
  partiesOptions: vi.fn(() => ({ queryKey: ['elections-analytics', 'party-results'] })),
}))

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: Record<string, unknown>) => options }))
vi.mock('@/features/elections/analytics/api/elections-analytics-ssr', () => ({ readAllEventsForSsr, readLocalMandatesForSsr, readPartyResultsForSsr }))
vi.mock('@/features/elections/analytics/hooks/use-elections-analytics', () => ({ allElectionEventsQueryOptions: eventsOptions, localMandatesQueryOptions: mandatesOptions, partyResultsQueryOptions: partiesOptions }))
vi.mock('@/config/env', () => ({ getSiteUrl: () => 'https://transparenta.eu' }))
vi.mock('@/lib/i18n', () => ({ translatorFor: () => ({ _: (descriptor: unknown) => String(descriptor) }) }))

const { Route } = await import('./index')

type LoaderInput = {
  readonly context: { readonly queryClient: { readonly prefetchQuery: ReturnType<typeof vi.fn> } }
  readonly abortController: AbortController
}
const route = Route as unknown as {
  readonly validateSearch: (search: unknown) => Record<string, unknown>
  readonly loader: (input: LoaderInput) => Promise<Record<string, unknown>>
  readonly headers: () => Record<string, string>
  readonly head: (input: { readonly match: { readonly context: { readonly locale: string } } }) => {
    readonly meta: readonly Record<string, string>[]
    readonly links: readonly Record<string, string>[]
  }
}

const input = (): LoaderInput => ({
  context: { queryClient: { prefetchQuery: vi.fn(() => new Promise(() => undefined)) } },
  abortController: new AbortController(),
})

/** Runs `body` with `globalThis.window` removed: the real loader-blocking sniff then says „server". */
async function asServerRender<T>(body: () => Promise<T>): Promise<T> {
  const realWindow = globalThis.window
  Reflect.deleteProperty(globalThis, 'window')
  try {
    return await body()
  } finally {
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  }
}

const EVENTS = { items: [], page: 1, pageSize: 100, total: 50, hasMore: false }
const MANDATES = { mayors: null }
const PARTIES = { c2024: null }

beforeEach(() => {
  readAllEventsForSsr.mockReset()
  readLocalMandatesForSsr.mockReset()
  readPartyResultsForSsr.mockReset()
  eventsOptions.mockClear()
  mandatesOptions.mockClear()
})

describe('/alegeri, the front door', () => {
  it('reads no key, and drops the old list’s page so an old link lands on the bare address', () => {
    expect(route.validateSearch(undefined)).toEqual({ pagina: undefined })
    expect(route.validateSearch({ pagina: 2 })).toEqual({ pagina: undefined })
    expect(route.validateSearch({ pagina: 'nimic', an: 2024 })).toEqual({ pagina: undefined })
  })

  it('starts the events, the mandates and the party results in the browser and returns at once', async () => {
    const loaderInput = input()
    await expect(route.loader(loaderInput)).resolves.toEqual({})
    expect(loaderInput.context.queryClient.prefetchQuery).toHaveBeenCalledWith({ queryKey: ['elections-analytics', 'all-events'] })
    expect(loaderInput.context.queryClient.prefetchQuery).toHaveBeenCalledWith({ queryKey: ['elections-analytics', 'local-mandates'] })
    expect(loaderInput.context.queryClient.prefetchQuery).toHaveBeenCalledWith({ queryKey: ['elections-analytics', 'party-results'] })
    expect(readAllEventsForSsr).not.toHaveBeenCalled()
  })

  it('reads the events, the mandates and the party results while server-rendering', async () => {
    readAllEventsForSsr.mockResolvedValue(EVENTS)
    readLocalMandatesForSsr.mockResolvedValue(MANDATES)
    readPartyResultsForSsr.mockResolvedValue(PARTIES)
    const loaderInput = input()
    await expect(asServerRender(() => route.loader(loaderInput))).resolves.toEqual({ events: EVENTS, mandates: MANDATES, parties: PARTIES })
    for (const read of [readAllEventsForSsr, readLocalMandatesForSsr, readPartyResultsForSsr]) expect(read).toHaveBeenCalledWith(loaderInput.abortController.signal)
  })

  it('leaves each failed server read to the page’s own query', async () => {
    readAllEventsForSsr.mockResolvedValue(EVENTS)
    readLocalMandatesForSsr.mockResolvedValue(undefined)
    readPartyResultsForSsr.mockResolvedValue(undefined)
    await expect(asServerRender(() => route.loader(input()))).resolves.toEqual({ events: EVENTS })
  })

  it('is never cached, by the browser or the CDN', () => {
    expect(route.headers()).toEqual({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store' })
  })

  it('names the page in the head, canonical on the bare address', () => {
    const head = route.head({ match: { context: { locale: 'ro' } } })
    expect(head.meta[0]).toEqual({ title: 'Alegeri — Transparenta.eu' })
    expect(head.meta).toContainEqual({ name: 'description', content: expect.stringContaining('Cum a votat România') })
    expect(head.links).toEqual(indexedLinks('https://transparenta.eu/alegeri'))
  })
})
