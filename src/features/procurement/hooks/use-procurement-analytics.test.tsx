import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetProcurementCutoff } from '../api/procurement-cutoff'
import { queryOf } from '../lib/analytics-model'
import { homeYear } from '../lib/home-model'
import type { InTurn } from '../lib/in-turn'
import { AnalyticsSeedContext, resetRecoveredBuilds, seedMap, useAnswer, usePopulationCounts, useRecords } from './use-procurement-analytics'
import { resetNewestKeyForTests } from '@/lib/disclosure-key'
import { retryAfterMs } from '@/lib/queryClient'
vi.mock('../api/procurement-da-release-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/procurement-da-release-status')>()),
  daSupplierReads: () => Promise.resolve({ figures: true, places: true, known: true }), disclosureVersion: () => Promise.resolve('v1') }))

/**
 * The page's generation guard against a fake API that serves one build at a
 * time and refuses any read pinned to another: no read runs without a
 * cutoff's build; a publication between requests is recovered once, and the
 * whole answer moves to the new build; a recovery that lands on the same
 * build stops, with a retry that reads the cutoff again.
 */

const api = vi.hoisted(() => ({
  served: '13',
  /** The D6 state the API serves its direct-purchase blocks under. */
  key: 'off',
  cutoffBuild: '13',
  cutoffFailures: 0,
  calls: [] as { readonly op: string; readonly build: unknown }[],
  /** How the records read fails, when it does: the busy API's answer, with or without its wait. */
  recordsError: null as null | { readonly code: string; readonly retryAfterSeconds?: number },
}))

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/graphql/graphql-client')>()
  return {
    ...actual,
    graphqlQuery: (_document: string, variables: Record<string, unknown> | undefined, options: { readonly operationName: string }) => {
      const op = options.operationName
      api.calls.push({ op, build: variables?.build })
      if (op === 'ProcurementCutoff') {
        if (api.cutoffFailures > 0) {
          api.cutoffFailures -= 1
          return Promise.reject(new Error('down'))
        }
        const meta = { buildId: api.cutoffBuild }
        return Promise.resolve({ nationalDirectMonths: [{ points: [], meta }], nationalAwardMonths: [{ points: [], meta }] })
      }
      if (op === 'AnalyticsRecords' && api.recordsError) {
        const { code, retryAfterSeconds } = api.recordsError
        return Promise.reject(new actual.GraphQLRequestError('busy', { graphQLErrors: [{ message: 'busy', path: ['l'], extensions: { code, ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }) } }] }))
      }
      if (variables?.build !== api.served) {
        return Promise.reject(new actual.GraphQLRequestError('stale', { graphQLErrors: [{ message: 'stale', extensions: { code: 'INVALID_INPUT', field: 'build' } }] }))
      }
      const block = { recordCount: api.served, withValueCount: '0', valueAwardedSum: null, avgValueAwarded: null, meta: { answerability: null, provisional: null, caveats: null, undatedInScope: null, disclosureKey: api.key } }
      if (op === 'AnalyticsFigures') return Promise.resolve({ now: { blocks: [block] }, before: { blocks: [block] } })
      if (op === 'AnalyticsRanking') return Promise.resolve({ r: [{ rankedBy: 'count', valueWithheldAssociationSum: null, buckets: [{ key: api.served, kind: 'top', recordCount: '1', withValueCount: '0', valueSum: null, shareOfScope: null }], meta: { disclosureKey: api.key } }] })
      if (op === 'AnalyticsConcentration') return Promise.resolve({ c: [{ supplierCount: null, top1Share: null, top5Share: null, meta: { disclosureKey: api.key } }] })
      return Promise.resolve({ n: [{ points: [], meta: { disclosureKey: api.key } }], v: [{ points: [], meta: { disclosureKey: api.key } }] })
    },
  }
})

const QUERY = queryOf({ tip: 'directe', judet: 'SB', dupa: 'cumparator' })
const pinned = () => api.calls.filter((call) => call.op !== 'ProcurementCutoff')
const cutoffReads = () => api.calls.filter((call) => call.op === 'ProcurementCutoff').length

function render(topN = 25) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(({ n }: { readonly n: number }) => useAnswer(QUERY, { topN: n, years: false }), { wrapper, initialProps: { n: topN } })
}

beforeEach(() => {
  api.served = '13'
  api.key = 'off'
  api.cutoffBuild = '13'
  api.cutoffFailures = 0
  api.calls = []
  forgetProcurementCutoff(homeYear())
  resetRecoveredBuilds()
  resetNewestKeyForTests()
})

describe('the page’s generation guard', () => {
  it('reads nothing unpinned when the cutoff fails, and its retry starts from the cutoff', async () => {
    api.cutoffFailures = 1
    const { result } = render()
    await waitFor(() => expect(result.current.cutoffFailed).toBe(true))
    expect(result.current.figures.isError).toBe(true)
    expect(result.current.ranking.isError).toBe(true)
    expect(pinned()).toEqual([])
    act(() => result.current.figures.retry())
    await waitFor(() => expect(result.current.figures.data?.now?.records).toBe(13))
    expect(pinned().every((call) => call.build === '13')).toBe(true)
  })

  it('moves the whole answer to a build published between two requests', async () => {
    const { result, rerender } = render()
    await waitFor(() => expect(result.current.figures.data?.now?.records).toBe(13))
    expect(result.current.ranking.data?.buckets[0]?.key).toBe('13')
    // Build 14 is published; the next read the page makes is still pinned to 13.
    api.served = '14'
    api.cutoffBuild = '14'
    rerender({ n: 100 })
    await waitFor(() => expect(result.current.figures.data?.now?.records).toBe(14))
    await waitFor(() => expect(result.current.ranking.data?.buckets[0]?.key).toBe('14'))
    expect(result.current.cutoff?.build).toBe('14')
    // One recovery: one more cutoff read, then every read on 14 — no figure of 13 beside a ranking of 14.
    expect(cutoffReads()).toBe(2)
    const after = pinned().slice(pinned().findIndex((call) => call.build === '14'))
    expect(after.every((call) => call.build === '14')).toBe(true)
  })

  it('a read refused for its publication re-plans once per newest key, then stops, said (D6, API doc 10)', async () => {
    // The API serves a supplier-privacy publication the plan (its status, `v1`) does not know.
    api.key = '2026-11-19T03:10:00.123456Z'
    const { result } = render()
    await waitFor(() => expect(cutoffReads()).toBe(2))
    await waitFor(() => expect(result.current.figures.isError).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 50))
    // Once for this key: no loop.
    expect(cutoffReads()).toBe(2)
  })

  it('a refusal that moves no key (an answer served unavailable) also re-plans once, then stops', async () => {
    api.key = 'unavailable'
    const { result } = render()
    await waitFor(() => expect(cutoffReads()).toBe(2))
    await waitFor(() => expect(result.current.figures.isError).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(cutoffReads()).toBe(2)
  })

  it('recovers once per refused build: the same build again stops, said, and a retry reads the cutoff again', async () => {
    // A cutoff from a node still on 13 while the reads land on 14.
    api.served = '14'
    const { result } = render()
    await waitFor(() => expect(cutoffReads()).toBe(2))
    await waitFor(() => expect(result.current.figures.isError).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(cutoffReads()).toBe(2)
    // The reader's retry starts from the cutoff, past the bound; the API now agrees on 14.
    api.cutoffBuild = '14'
    act(() => result.current.figures.retry())
    await waitFor(() => expect(result.current.figures.data?.now?.records).toBe(14))
    expect(cutoffReads()).toBe(3)
  })
})

describe('useRecords', () => {
  const RECORDS = queryOf({ tip: 'directe', judet: 'SB', dupa: 'inregistrari' })
  const CUTOFF = { direct: `${homeYear()}-05`, contract: `${homeYear()}-05`, builds: { direct: '13', contract: '13' }, build: '13', disclosure: 'v1' }
  const records = () => api.calls.filter((call) => call.op === 'AnalyticsRecords').length

  function renderRecords() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: (_count, error) => retryAfterMs(error) ?? 0 } } })
    const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return renderHook(() => useRecords(RECORDS, CUTOFF, 'value_desc', 1), { wrapper })
  }

  beforeEach(() => {
    api.calls.length = 0
    api.recordsError = null
  })

  it('reads a busy API’s answer once more, after the wait it asks (DA-007)', async () => {
    api.recordsError = { code: 'SERVICE_UNAVAILABLE', retryAfterSeconds: 0.05 }
    const { result } = renderRecords()
    await waitFor(() => expect(result.current.read.isError).toBe(true))
    expect(records()).toBe(2)
  })

  it('reads no other failure again: the pin guard’s retry starts over', async () => {
    for (const error of [{ code: 'SERVICE_UNAVAILABLE' }, { code: 'INTERNAL_SERVER_ERROR', retryAfterSeconds: 0.05 }]) {
      api.calls.length = 0
      api.recordsError = error
      const { result, unmount } = renderRecords()
      await waitFor(() => expect(result.current.read.isError).toBe(true))
      expect(records()).toBe(1)
      unmount()
    }
  })
})

describe('a page its server could not finish in time', () => {
  // No place filter: every tab has a count of its own.
  const strings = { tip: 'directe', dupa: 'cumparator' } as const
  const question = queryOf(strings)
  /** The page's own reads: the answer, the tabs' counts and the list, as it opens. */
  const open = (inTurn: InTurn | null) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <AnalyticsSeedContext value={{ reads: seedMap([]), latest: null, inTurn }}>{children}</AnalyticsSeedContext>
      </QueryClientProvider>
    )
    return renderHook(
      () => {
        const answer = useAnswer(question, { topN: 25, years: true })
        return { answer, counts: usePopulationCounts(strings), records: useRecords(question, answer.cutoff, 'value_desc', 1) }
      },
      { wrapper },
    )
  }

  it('asks for every missing part through its turn, none beside it', async () => {
    const waiting: (() => void)[] = []
    const inTurn: InTurn = (read) => new Promise((resolve, reject) => waiting.push(() => void read().then(resolve, reject)))
    const { result } = open(inTurn)
    await waitFor(() => expect(waiting.length).toBeGreaterThan(3))
    expect(pinned()).toEqual([])
    expect(result.current.answer.figures).toMatchObject({ data: undefined, isError: false })
    act(() => waiting.shift()!())
    await waitFor(() => expect(result.current.answer.figures.data?.now?.records).toBe(13))
    expect(pinned()).toHaveLength(1)
    // Each part has its turn, the other tabs' counts and the list among them.
    const parts = waiting.length
    act(() => waiting.splice(0).forEach((ask) => ask()))
    await waitFor(() => expect(result.current.counts).toMatchObject({ contracte: { value: 13 }, acorduri: { value: 13 } }))
    expect(pinned()).toHaveLength(1 + parts)
    expect(pinned().map((call) => call.op)).toEqual(expect.arrayContaining(['AnalyticsConcentration', 'AnalyticsRanking', 'AnalyticsSeries', 'AnalyticsRecords']))
  })

  it('asks at once on any other page', async () => {
    const { result } = open(null)
    await waitFor(() => expect(result.current.answer.figures.data?.now?.records).toBe(13))
    expect(pinned().length).toBeGreaterThan(3)
  })
})
