import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withDeadline } from '@/lib/ssr/deadline-signal'

const hub = vi.hoisted(() => vi.fn())
const context = vi.hoisted(() => vi.fn())
vi.mock('./graphql/statistics-fetchers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./graphql/statistics-fetchers')>()),
  fetchStatisticsTerritoryHubData: (...args: unknown[]) => hub(...args),
  fetchStatisticsTerritoryHubContext: (...args: unknown[]) => context(...args),
}))

const { fetchStatisticsTerritoryHubLive } = await import('./statistics-api.live')

const CLUJ = { groups: [], identity: { siruta: '54975', name: 'MUNICIPIUL CLUJ-NAPOCA', level: 'LAU', countyName: 'Cluj', countyCode: 'CJ' } }

describe('a territory without its county’s and the country’s references', () => {
  const realWindow = globalThis.window
  beforeEach(() => {
    hub.mockReset().mockResolvedValue(CLUJ)
    context.mockReset()
    vi.useFakeTimers()
    // A server render has no window, and only a server render has a limit.
    Reflect.deleteProperty(globalThis, 'window')
  })
  afterEach(() => {
    vi.useRealTimers()
    Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
  })

  it('is still that territory when they cannot be read, and when they are late', async () => {
    context.mockRejectedValueOnce(new Error('down'))
    await expect(fetchStatisticsTerritoryHubLive('54975', withDeadline(undefined, 5_000))).resolves.toMatchObject({ identity: { siruta: '54975' }, benchmarksUnavailable: true })
    context.mockImplementationOnce(({ signal }: { readonly signal?: AbortSignal }) => new Promise((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason), { once: true })))
    const reading = fetchStatisticsTerritoryHubLive('54975', withDeadline(undefined, 5_000))
    await vi.advanceTimersByTimeAsync(3_000)
    await expect(reading).resolves.toMatchObject({ identity: { siruta: '54975' }, benchmarksUnavailable: true })
  })

  it('fails when the reader left', async () => {
    const reader = new AbortController()
    context.mockImplementationOnce(() => new Promise(() => undefined))
    const reading = fetchStatisticsTerritoryHubLive('54975', reader.signal)
    const outcome = expect(reading).rejects.toMatchObject({ name: 'AbortError' })
    await vi.advanceTimersByTimeAsync(0)
    reader.abort()
    await outcome
  })
})
