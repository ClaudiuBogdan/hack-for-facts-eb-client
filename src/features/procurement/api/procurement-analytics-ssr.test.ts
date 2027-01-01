import { beforeEach, describe, expect, it, vi } from 'vitest'
import { newestKey } from '@/lib/disclosure-key'
import { homeYear } from '../lib/home-model'
import { forgetProcurementCutoff } from './procurement-cutoff'
import { readProcurementAnalyticsForSsr } from './procurement-analytics-ssr'
import { resetDaReleaseForTests } from './procurement-da-release-status'
// The disclosure publication direct purchases are kept under (D6), alongside the build.
const release = vi.hoisted(() => ({ disclosure: 'v1' as string | null, queue: [] as (string | null)[] }))
// A server render with a sign-in configured: anonymous, so page one only.
vi.mock('@/components/auth/use-paging-gate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/auth/use-paging-gate')>()),
  canReadLaterPagesNow: () => false,
}))

vi.mock('./procurement-da-release-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./procurement-da-release-status')>()),
  daSupplierReads: () => Promise.resolve({ figures: true, places: true, known: true }), disclosureVersion: () => Promise.resolve(release.queue.length > 0 ? release.queue.shift()! : release.disclosure) }))

/**
 * The server render's generation guard: without a cutoff's build it reads no
 * analysis at all (the browser reads, pinned); a read refused for its build
 * forgets the kept cutoff, so the next render starts from the new build, and
 * a render that met a refusal is never kept.
 */

const api = vi.hoisted(() => ({
  served: '13',
  /** The D6 state the API serves its direct-purchase blocks under. */
  key: 'off',
  cutoffBuild: '13',
  cutoffFails: false,
  brokenTab: false,
  failBatch: false,
  tabCode: null as string | null,
  calls: [] as { readonly op: string; readonly build: unknown }[],
  /** While set, every ranking waits for it: the test holds the cap's slots. */
  rankingHold: null as Promise<void> | null,
}))

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/graphql/graphql-client')>()
  return {
    ...actual,
    graphqlQuery: (_document: string, variables: Record<string, unknown> | undefined, options: { readonly operationName: string; readonly signal?: AbortSignal }) => {
      const op = options.operationName
      api.calls.push({ op, build: variables?.build })
      if (op === 'ProcurementGeographyOptions') return Promise.resolve({ referenceRegions: [], referenceCounties: [] })
      if (op === 'AnalyticsCpvDivisions') return Promise.resolve({ procurementCpvDivisions: [] })
      if (op === 'ProcurementCutoff') {
        if (api.cutoffFails) return Promise.reject(new Error('down'))
        const meta = { buildId: api.cutoffBuild }
        return Promise.resolve({ nationalDirectMonths: [{ points: [], meta }], nationalAwardMonths: [{ points: [], meta }] })
      }
      if (op === 'AnalyticsNames') return Promise.resolve({ labels: [], cpv: [{ cpvCode: '33600000', labelRo: 'Produse farmaceutice', labelEn: 'Pharmaceutical products' }] })
      if (variables?.build !== api.served) {
        return Promise.reject(new actual.GraphQLRequestError('stale', { graphQLErrors: [{ message: 'stale', extensions: { code: 'INVALID_INPUT', field: 'build' } }] }))
      }
      const block = { recordCount: '1', withValueCount: '0', valueAwardedSum: null, avgValueAwarded: null, meta: { answerability: null, provisional: null, caveats: null, undatedInScope: null, disclosureKey: api.key } }
      if (op === 'AnalyticsContractTabs') {
        if (api.failBatch) return Promise.reject(new Error('failed tab query'))
        if (api.tabCode) return Promise.reject(new actual.GraphQLRequestError('tab', {
          graphQLErrors: [{ message: 'refused', path: ['frameworks'], extensions: { code: api.tabCode } }],
        }))
        return Promise.resolve({
          awards: { blocks: [{ ...block, recordCount: '17' }] },
          frameworks: api.brokenTab ? {} : { blocks: [{ ...block, recordCount: '23' }] },
        })
      }
      if (op === 'AnalyticsFigures') return Promise.resolve({ now: { blocks: [block] }, before: { blocks: [block] } })
      if (op === 'AnalyticsRecords') return Promise.resolve({ l: { total: '0', items: [], meta: { answerability: 'served', disclosureKey: api.key } } })
      if (op === 'AnalyticsRanking') {
        const answer = { r: [{ rankedBy: 'count', valueWithheldAssociationSum: null, buckets: [], meta: { disclosureKey: api.key } }] }
        const hold = api.rankingHold
        if (!hold) return Promise.resolve(answer)
        // A held ranking still fails when its signal aborts, as a fetch does: the render's budget frees its slot.
        return new Promise((resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true })
          void hold.then(() => resolve(answer))
        })
      }
      // Direct purchases' ranking by supplier comes with its concentration.
      if (op === 'AnalyticsSuppliers') return Promise.resolve({ r: [{ rankedBy: 'count', valueWithheldAssociationSum: null, buckets: [], meta: { disclosureKey: api.key } }], c: [{ supplierCount: null, top1Share: null, top5Share: null, meta: { disclosureKey: api.key } }] })
      if (op === 'AnalyticsConcentration') return Promise.resolve({ c: [{ supplierCount: null, top1Share: null, top5Share: null, meta: { disclosureKey: api.key } }] })
      return Promise.resolve({ n: [{ points: [], meta: { disclosureKey: api.key } }], v: [{ points: [], meta: { disclosureKey: api.key } }] })
    },
  }
})

const analysis = () => api.calls.filter((call) => call.op.startsWith('Analytics') && call.op !== 'AnalyticsCpvDivisions')
const cutoffReads = () => api.calls.filter((call) => call.op === 'ProcurementCutoff').length
const rankings = () => analysis().filter((call) => call.op === 'AnalyticsRanking' || call.op === 'AnalyticsSuppliers').length
const isRanking = (entry: { readonly key: readonly unknown[] }) => entry.key[2] === 'ranking'

beforeEach(() => {
  api.served = '13'
  api.key = 'off'
  release.queue = []
  resetDaReleaseForTests()
  api.cutoffBuild = '13'
  api.cutoffFails = false
  api.brokenTab = false
  api.failBatch = false
  api.tabCode = null
  api.calls = []
  api.rankingHold = null
  release.disclosure = 'v1'
  forgetProcurementCutoff(homeYear())
})

describe('readProcurementAnalyticsForSsr', () => {
  it('reads no analysis without a cutoff’s build, and keeps no such render', async () => {
    api.cutoffFails = true
    const read = await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'AB', dupa: 'inregistrari' })
    expect(read).toMatchObject({ complete: false, late: true })
    expect(analysis()).toEqual([])
  })

  it('names a category whatever else is late or down: its answer, or the cutoff the answer hangs on', async () => {
    const named = { ro: 'Produse farmaceutice', en: 'Pharmaceutical products' }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      api.rankingHold = new Promise(() => undefined)
      const late = readProcurementAnalyticsForSsr({ cpv: '336', dupa: 'autoritate' })
      await vi.advanceTimersByTimeAsync(2_600)
      expect(await late).toMatchObject({ complete: false, late: true, landingName: named })
    } finally {
      vi.useRealTimers()
    }
    expect(rankings()).toBe(1)
    forgetProcurementCutoff(homeYear())
    api.cutoffFails = true
    api.calls = []
    expect(await readProcurementAnalyticsForSsr({ cpv: '336' })).toMatchObject({ complete: false, landingName: named })
    expect(analysis().map((call) => call.op)).toEqual(['AnalyticsNames'])
  })

  it('reads both contract tabs once and seeds their separate exact scopes', async () => {
    const read = await readProcurementAnalyticsForSsr({ tip: 'directe', cpv: '45', dupa: 'inregistrari' })
    expect(analysis().filter((call) => call.op === 'AnalyticsContractTabs')).toEqual([{ op: 'AnalyticsContractTabs', build: '13' }])
    expect(analysis().filter((call) => call.op === 'AnalyticsFigures')).toHaveLength(1)
    const tabs = read.seed.filter((entry) => entry.key[2] === 'figures' && entry.key[3] === '13')
    expect(tabs).toHaveLength(2)
    const tab = (kind: string) => tabs.find((entry) => (entry.key[4] as { recordKind: string }).recordKind === kind)
    expect(tab('contract_award')?.data).toMatchObject({ now: { records: 17 }, before: null })
    expect(tab('framework_agreement')?.data).toMatchObject({ now: { records: 23 }, before: null })
    expect(tab('framework_agreement')?.key[4]).toMatchObject({ frameworkRole: 'framework_ceiling', cpvDivision: '45' })
  })

  it('never pairs a direct-purchase read with a contract tab', async () => {
    await readProcurementAnalyticsForSsr({ tip: 'contracte' })
    expect(analysis().some((call) => call.op === 'AnalyticsContractTabs')).toBe(false)
  })

  it('keeps the active answer and fails closed if a tab is missing or the shared call fails', async () => {
    for (const fail of [false, true]) {
      api.brokenTab = true
      api.failBatch = fail
      const read = await readProcurementAnalyticsForSsr({ tip: 'directe' })
      expect(read.complete).toBe(false)
      expect(read.seed.filter((entry) => entry.key[2] === 'figures' && entry.key[3] === '13')).toHaveLength(fail ? 0 : 1)
      expect(read.seed.some((entry) => entry.key[2] === 'figures' && entry.key[3] === '13|v1')).toBe(true)
    }
  })

  it('recovers only the valid sibling for a field refusal and never retries a shared failure', async () => {
    for (const code of ['INVALID_INPUT', 'TIMEOUT', 'RATE_LIMITED', 'UNAUTHENTICATED']) {
      api.calls = []
      api.tabCode = code
      const read = await readProcurementAnalyticsForSsr({ tip: 'directe', cpv: '45' })
      expect(read.complete).toBe(false)
      const tabs = read.seed.filter((entry) => entry.key[2] === 'figures' && entry.key[3] === '13')
      expect(analysis().filter((call) => call.op === 'AnalyticsFigures')).toHaveLength(code === 'INVALID_INPUT' ? 2 : 1)
      if (code === 'INVALID_INPUT') {
        expect(tabs).toHaveLength(1)
        expect(tabs[0]?.key[4]).toMatchObject({ recordKind: 'contract_award', cpvDivision: '45' })
      } else expect(tabs).toHaveLength(0)
    }
  })

  it('shares an identical annual series within a render only and never combines unequal windows', async () => {
    const full = { tip: 'directe', dupa: 'an', perioada: `2018-01..${homeYear()}-12` }
    const calls = () => analysis().filter((call) => call.op === 'AnalyticsSeries').length
    const read = await readProcurementAnalyticsForSsr(full)
    expect(calls()).toBe(1)
    expect(read.seed.filter((entry) => ['series', 'years'].includes(String(entry.key[2])))).toHaveLength(2)
    await readProcurementAnalyticsForSsr(full)
    expect(calls()).toBe(2)
    await readProcurementAnalyticsForSsr({ ...full, perioada: '2024' })
    expect(calls()).toBe(4)
  })

  it('pins every seeded read, the records included, to the cutoff’s build', async () => {
    const read = await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'BV', dupa: 'inregistrari' })
    expect(read).not.toHaveProperty('late')
    expect(analysis().map((call) => call.op)).toContain('AnalyticsRecords')
    // County filters aren't supported on the two contract tabs. Never ask a broader question.
    expect(analysis().some((call) => call.op === 'AnalyticsContractTabs')).toBe(false)
    expect(analysis().every((call) => call.build === '13')).toBe(true)
    // Every seeded direct-purchase key carries the build and the disclosure publication (D6: a publish can withhold a supplier without a new build).
    const keys = read.seed.map((entry) => entry.key).filter((key) => ['figures', 'records'].includes(String(key[2])))
    expect(keys.length).toBeGreaterThan(0)
    // Direct purchases under '13|v1'; the other tabs' counts (contracts, frameworks) under the contract build alone.
    expect(keys.every((key) => key[3] === '13|v1' || key[3] === '13')).toBe(true)
    expect(keys.filter((key) => key[3] === '13|v1').length).toBeGreaterThan(0)
  })

  it('keeps no render whose disclosure publication cannot be read: not in the memo, not by the CDN (D6)', async () => {
    release.disclosure = null
    const first = await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'VS' })
    expect(first.complete).toBe(false)
    const before = analysis().length
    await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'VS' })
    // Read again, not served from the memo.
    expect(analysis().length).toBeGreaterThan(before)
  })

  it('reads the records’ order the address holds on their first page, whatever page it asks: a server render is anonymous (owner, 1 December 2026)', async () => {
    const read = await readProcurementAnalyticsForSsr({ tip: 'contracte', judet: 'IS', dupa: 'inregistrari', ordine: 'data', pagina: 3 })
    const records = read.seed.find((entry) => entry.key[2] === 'records')?.key
    // Seeded under the first page's key, the one the browser reads until it knows the reader signed in.
    expect(records?.slice(-2)).toEqual(['date_desc', 1])
    expect(api.calls.filter((call) => call.op === 'AnalyticsRecords')).toHaveLength(1)
    const first = await readProcurementAnalyticsForSsr({ tip: 'contracte', judet: 'IS', dupa: 'inregistrari', ordine: 'data' })
    expect(first.seed.find((entry) => entry.key[2] === 'records')?.key).toEqual(records)
  })

  it('asks for at most the pod’s bound of contract supplier rankings at once; past it the render does not ask and is not kept (PROC-005)', async () => {
    let open!: () => void
    api.rankingHold = new Promise<void>((resolve) => {
      open = resolve
    })
    const started: Promise<unknown>[] = []
    const render = (search: Record<string, unknown>) => {
      const read = readProcurementAnalyticsForSsr(search)
      started.push(read)
      return read
    }
    try {
      // Two in flight: the bound outside production.
      const held = [render({ tip: 'contracte', dupa: 'firma' }), render({ tip: 'acorduri', dupa: 'firma' })]
      await vi.waitFor(() => expect(rankings()).toBe(2))
      // Another question (ranked by value, not the first one's count): past the bound, not asked.
      const past = await render({ tip: 'contracte', dupa: 'firma', masura: 'lei' })
      expect(rankings()).toBe(2)
      expect(past.complete).toBe(false)
      expect(past.seed.some(isRanking)).toBe(false)
      // A direct-purchase supplier ranking is not bounded, nor is a contract ranking by another dimension.
      const direct = render({ tip: 'directe', dupa: 'firma' })
      await vi.waitFor(() => expect(rankings()).toBe(3))
      // It comes in one request with its concentration, neither read alone.
      expect(analysis().filter((call) => call.op === 'AnalyticsSuppliers')).toHaveLength(1)
      const byCategory = render({ tip: 'contracte', dupa: 'diviziune' })
      await vi.waitFor(() => expect(rankings()).toBe(4))
      open()
      for (const read of await Promise.all([...held, direct, byCategory])) expect(read.seed.some(isRanking)).toBe(true)
      // The slots are free again.
      api.rankingHold = null
      const after = await render({ tip: 'contracte', dupa: 'firma', masura: 'lei' })
      expect(rankings()).toBe(5)
      expect(after.seed.some(isRanking)).toBe(true)
    } finally {
      open()
      await Promise.allSettled(started)
    }
  })

  it('frees a slot when the render’s budget aborts a held contract supplier ranking (PROC-005)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.rankingHold = new Promise<void>(() => undefined)
    const held = [readProcurementAnalyticsForSsr({ tip: 'contracte', dupa: 'firma' }), readProcurementAnalyticsForSsr({ tip: 'acorduri', dupa: 'firma' })]
    try {
      await vi.waitFor(() => expect(rankings()).toBe(2))
      await vi.advanceTimersByTimeAsync(3_600)
      for (const read of await Promise.all(held)) {
        expect(read.complete).toBe(false)
        expect(read.seed.some(isRanking)).toBe(false)
      }
    } finally {
      vi.useRealTimers()
      await Promise.allSettled(held)
    }
    api.rankingHold = null
    const after = await readProcurementAnalyticsForSsr({ tip: 'contracte', dupa: 'firma', masura: 'lei' })
    expect(rankings()).toBe(3)
    expect(after.seed.some(isRanking)).toBe(true)
  })

  it('asks for one contract supplier ranking at a time in production (PROC-005)', async () => {
    vi.resetModules()
    // The test setup's env mock (`src/test/setup.ts`), with production's environment.
    const { env, getSiteUrl, isNgoRegistryEnabled } = await import('@/config/env')
    vi.doMock('@/config/env', () => ({ env: { ...env, VITE_APP_ENVIRONMENT: 'production' }, getSiteUrl, isNgoRegistryEnabled }))
    let open!: () => void
    api.rankingHold = new Promise<void>((resolve) => {
      open = resolve
    })
    const started: Promise<unknown>[] = []
    try {
      const { readProcurementAnalyticsForSsr: readInProduction } = await import('./procurement-analytics-ssr')
      const first = readInProduction({ tip: 'contracte', dupa: 'firma' })
      started.push(first)
      await vi.waitFor(() => expect(rankings()).toBe(1))
      const second = readInProduction({ tip: 'acorduri', dupa: 'firma' })
      started.push(second)
      const past = await second
      expect(rankings()).toBe(1)
      expect(past.seed.some(isRanking)).toBe(false)
      open()
      expect((await first).seed.some(isRanking)).toBe(true)
    } finally {
      open()
      await Promise.allSettled(started)
      vi.doUnmock('@/config/env')
      vi.resetModules()
    }
  })

  it('forgets the kept cutoff when a read is refused for its build: the next render starts from the new one', async () => {
    await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'CJ' })
    expect(cutoffReads()).toBe(1)
    // Build 14 is published while the process still keeps the cutoff of 13.
    api.served = '14'
    const refused = await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'SB' })
    // Refused for its build, not late: the browser starts over at once.
    expect(refused).toMatchObject({ complete: false })
    expect(refused).not.toHaveProperty('late')
    api.cutoffBuild = '14'
    const next = await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'SB' })
    expect(cutoffReads()).toBe(2)
    expect(next.seed.find((entry) => entry.key[2] === 'figures')?.key[3]).toBe('14|v1')
  })

  it('two renders in one process across a key advance: the one planned under the older key keeps nothing, and neither loops (API doc 10)', async () => {
    const P1 = '2026-11-18T03:10:00.123456Z'
    const P2 = '2026-11-19T03:10:00.123456Z'
    // The API has published P2. One render planned under P1 (a status read just before), the other under P2.
    api.key = P2
    release.queue = [`on:t1:d6:${P1}`, `on:t1:d6:${P2}`]
    release.disclosure = `on:t1:d6:${P2}`
    const [older, newer] = await Promise.all([
      readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'AG', dupa: 'inregistrari' }),
      readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'AR', dupa: 'inregistrari' }),
    ])
    const keptUnderP1 = [...older.seed, ...newer.seed].filter((entry) => String(entry.key[3]).includes(P1))
    expect(keptUnderP1).toEqual([])
    expect(older.complete).toBe(false)
    expect(newer.complete).toBe(true)
    expect(newestKey()).toBe(P2)
    // Each render asks once per read: nothing retries in a loop.
    const perRender = analysis().length / 2
    expect(perRender).toBeLessThanOrEqual(6)
    // A later render plans under P2 and is whole.
    const after = await readProcurementAnalyticsForSsr({ tip: 'directe', judet: 'AG', dupa: 'inregistrari' })
    expect(after.complete).toBe(true)
  })
})
