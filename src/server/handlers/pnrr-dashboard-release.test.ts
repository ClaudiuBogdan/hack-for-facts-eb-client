import { AsyncLocalStorage } from 'node:async_hooks'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import { withSsrVisitor } from '@/lib/api/ssr-visitor'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { withVisitorScope } from '@/server/visitor-scope'
import {
  FIXTURE_RELEASE_ID,
  makeFixtureRelease,
  makeFixtureSnapshotEnvelope,
  NEXT_FIXTURE_RELEASE_ID,
} from '@/features/pnrr/lib/pnrr-api-snapshot.fixture'
import {
  loadPnrrReleaseModel,
  PNRR_DASHBOARD_SNAPSHOT_MAX_BYTES,
  readPnrrActiveRelease,
  readReadyPnrrReleaseModel,
  resetPnrrDashboardReleaseState,
} from './pnrr-dashboard-release'

let activeRelease: PnrrLiveRelease
let now: number
const readRelease = vi.fn(async () => activeRelease)
const answerSnapshot = async (input: RequestInfo | URL): Promise<Response> => {
  const releaseId = new URL(String(input)).searchParams.get('assertReleaseId')
  return new Response(JSON.stringify(makeFixtureSnapshotEnvelope(releaseId ?? '')))
}
const fetchSnapshot = vi.fn(answerSnapshot)

beforeEach(() => {
  now = 0
  activeRelease = makeFixtureRelease(FIXTURE_RELEASE_ID)
  readRelease.mockClear()
  fetchSnapshot.mockClear()
  resetPnrrDashboardReleaseState({
    readRelease,
    fetchSnapshot: fetchSnapshot as unknown as typeof fetch,
    apiBaseUrl: () => 'https://example.test',
    now: () => now,
  })
})

describe('the PNRR release store', () => {
  it('re-reads the active release after a minute, or sooner (rate-limited) when a browser declares another', async () => {
    await readPnrrActiveRelease()
    await readPnrrActiveRelease()
    expect(readRelease).toHaveBeenCalledTimes(1)

    await readPnrrActiveRelease('some-other-release')
    await readPnrrActiveRelease('some-other-release')
    expect(readRelease).toHaveBeenCalledTimes(2)

    now += 61_000
    await readPnrrActiveRelease()
    expect(readRelease).toHaveBeenCalledTimes(3)
  })

  it('refuses a snapshot over the size limit without reading it into memory', async () => {
    fetchSnapshot.mockResolvedValueOnce(
      new Response('{}', {
        headers: {
          'content-length': String(PNRR_DASHBOARD_SNAPSHOT_MAX_BYTES + 1),
        },
      }),
    )

    await expect(loadPnrrReleaseModel(activeRelease)).rejects.toThrow(
      /size limit/,
    )
    expect(readReadyPnrrReleaseModel(FIXTURE_RELEASE_ID)).toBeNull()
  })

  it('refuses a snapshot that does not match the contract', async () => {
    fetchSnapshot.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          data: { release: activeRelease, observations: [{}] },
        }),
      ),
    )

    await expect(loadPnrrReleaseModel(activeRelease)).rejects.toThrow()
    expect(readReadyPnrrReleaseModel(FIXTURE_RELEASE_ID)).toBeNull()
  })

  it.each([
    ['as text', { year: 2026, months: 11, ronPerEur: '5.2079', ronPerUsd: '4.5207' }, { year: 2026, months: 11, ronPerEur: 5.2079, ronPerUsd: 4.5207 }],
    ['null', null, null],
    ['not at all', undefined, null],
  ])('reads the exchange rates the API sends %s', async (_name, exchangeRates, expected) => {
    const { ok, data } = makeFixtureSnapshotEnvelope(FIXTURE_RELEASE_ID)
    fetchSnapshot.mockResolvedValueOnce(new Response(JSON.stringify({ ok, data: { ...data, exchangeRates } })))

    expect((await loadPnrrReleaseModel(activeRelease)).model.exchangeRates).toEqual(expected)
  })

  it('keeps only the newest release models in memory', async () => {
    const third = makeFixtureRelease('pnrr-release-v1:mipe-20261215T000000Z')

    await loadPnrrReleaseModel(activeRelease)
    await loadPnrrReleaseModel(makeFixtureRelease(NEXT_FIXTURE_RELEASE_ID))
    await loadPnrrReleaseModel(third)

    expect(readReadyPnrrReleaseModel(FIXTURE_RELEASE_ID)).toBeNull()
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull()
    expect(readReadyPnrrReleaseModel(third.releaseId)?.model.projectCount).toBe(3)
  })
})

describe('a release the API changes to', () => {
  const next = makeFixtureRelease(NEXT_FIXTURE_RELEASE_ID)
  /** The store's own clock and the timers move together. */
  const pass = async (seconds: number) => {
    for (let second = 0; second < seconds; second += 1) {
      now += 1_000
      await vi.advanceTimersByTimeAsync(1_000)
    }
  }

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    resetPnrrDashboardReleaseState()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    readRelease.mockImplementation(async () => activeRelease)
    fetchSnapshot.mockImplementation(answerSnapshot)
  })

  it('starts loading within half a minute, without a visitor', async () => {
    await loadPnrrReleaseModel(activeRelease)
    activeRelease = next
    await pass(30)

    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull()
    // The one before stays in memory beside it.
    expect(readReadyPnrrReleaseModel(FIXTURE_RELEASE_ID)).not.toBeNull()
  })

  it('costs one small question each half minute, however many releases follow, and one snapshot each', async () => {
    await loadPnrrReleaseModel(activeRelease)
    await pass(300)
    expect(readRelease).toHaveBeenCalledTimes(10)
    expect(fetchSnapshot).toHaveBeenCalledTimes(1)

    activeRelease = next
    await pass(300)
    activeRelease = makeFixtureRelease('pnrr-release-v1:mipe-20261215T000000Z')
    await pass(300)
    expect(readRelease).toHaveBeenCalledTimes(30)
    expect(fetchSnapshot).toHaveBeenCalledTimes(3)
    expect(readReadyPnrrReleaseModel(activeRelease.releaseId)).not.toBeNull()
  })

  it('is not asked for by a server that has no figures yet', async () => {
    await readPnrrActiveRelease()
    await pass(300)

    expect(readRelease).toHaveBeenCalledTimes(1)
    expect(fetchSnapshot).not.toHaveBeenCalled()
  })

  it('is asked for again after a question that failed', async () => {
    await loadPnrrReleaseModel(activeRelease)
    activeRelease = next
    readRelease.mockRejectedValueOnce(new Error('unreachable'))
    await pass(30)
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).toBeNull()

    await pass(30)
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull()
  })

  it('is asked for again after a question that never ends by itself', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => withDeadline(undefined, ms)!)
    await loadPnrrReleaseModel(activeRelease)
    activeRelease = next
    readRelease.mockImplementationOnce(() => new Promise<never>(() => undefined))
    await pass(60)
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull()
  })

  it('is loaded at a later try when the first is refused: the API’s servers change one after the other', async () => {
    await loadPnrrReleaseModel(activeRelease)
    activeRelease = next
    fetchSnapshot.mockResolvedValueOnce(new Response('{}', { status: 409 }))
    await pass(30)
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).toBeNull()

    await pass(60)
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull()
  })

  it('whose snapshot cannot be read is tried five times, then left to the next visitor', async () => {
    await loadPnrrReleaseModel(activeRelease)
    activeRelease = next
    fetchSnapshot.mockImplementation(async () => new Response('{}', { status: 500 }))
    await pass(3_600)
    expect(fetchSnapshot).toHaveBeenCalledTimes(1 + 5)

    fetchSnapshot.mockImplementation(answerSnapshot)
    // A visitor's.
    await loadPnrrReleaseModel(next)
    expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull()
  })

  it('is asked about in nobody’s name, whoever the first visitor was', async () => {
    // A real timer, only quicker: a fake one does not run in the request that started it.
    vi.useRealTimers()
    const every = globalThis.setInterval
    vi.stubGlobal('setInterval', (run: () => void) => every(run, 1))
    const api = 'http://hack-for-facts-eb-server.transparenta-eu-prod.svc.cluster.local/api/v1/graphql'
    const addressSent = () => new Headers(withSsrVisitor(api, {}).headers).get('cf-connecting-ip')
    const visitor = new Request('https://transparenta.eu/', { headers: { 'cf-connecting-ip': '192.0.2.1' } })
    const anotherScope = new AsyncLocalStorage<string>()

    await withVisitorScope(visitor, () => anotherScope.run('kept for the request', async () => {
      expect(addressSent()).toBe('192.0.2.1')
      await loadPnrrReleaseModel(activeRelease)
    }))
    const seen: unknown[] = []
    const note = () => seen.push(addressSent(), anotherScope.getStore())
    readRelease.mockImplementation(async () => (note(), next))
    fetchSnapshot.mockImplementation(async (url) => (note(), answerSnapshot(url)))
    await vi.waitFor(() => expect(readReadyPnrrReleaseModel(NEXT_FIXTURE_RELEASE_ID)).not.toBeNull())
    expect(new Set(seen)).toEqual(new Set([null, undefined]))
  })
})
