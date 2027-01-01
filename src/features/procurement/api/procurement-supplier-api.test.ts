import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { companyProfile } from '@/features/private-companies/lib/company-profile.fixture'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { homeYear } from '../lib/home-model'
import { periodOf } from '../lib/profile-period'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))
vi.mock('./procurement-da-release-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./procurement-da-release-status')>()),
  disclosureVersion: () => Promise.resolve('off:-:nod6:-'),
  daSupplierReads: () => Promise.resolve({ figures: true, places: true, known: true }),
}))
const fetchPrivateCompanyProfile = vi.fn()
vi.mock('@/features/private-companies/api/private-company-api', () => ({ fetchPrivateCompanyProfile: (...args: unknown[]) => fetchPrivateCompanyProfile(...args) }))

const { echoWithholds, fetchProcurementSupplier, fetchProcurementSupplierDirect, supplierCategoryFields, supplierFigureFields, supplierKeyFields } = await import(
  './procurement-supplier-api'
)

type Raw = Record<string, unknown>

/** Autumn of the year in progress: it has finished months behind it, whatever day the suite runs. */
const LATEST = homeYear()
const TODAY = new Date(`${LATEST + 1}-09-27T10:00:00Z`)
const PART = LATEST + 1
const series = (points: Record<string, string | null>) => [{ points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })), meta: { buildId: '13' } }]
const top = (key: string, recordCount: string, valueSum: string | null, shareOfScope: string | null = null) => ({ key, kind: 'top', recordCount, withValueCount: recordCount, valueSum, shareOfScope })
const months = (year: number, count: string, through = 12) =>
  Object.fromEntries(Array.from({ length: through }, (_, index) => [`${year}-${String(index + 1).padStart(2, '0')}`, count]))

/** Every analysis alias of a request answered empty, as the API answers a scope with no records. */
function emptyAnalysis(query: string): Raw {
  const raw: Raw = {}
  for (const [, alias, kind] of query.matchAll(/(\w+): procurement(Stats|Series|Breakdown)\(/g)) {
    raw[alias as string] =
      kind === 'Stats'
        ? { blocks: [{ recordCount: '0', withValueCount: '0', valueAwardedSum: null }] }
        : kind === 'Series'
          ? [{ points: [], meta: { buildId: '13' } }]
          : [{ rankedBy: 'value', buckets: [] }]
  }
  return raw
}

interface Answers {
  readonly analysis?: Readonly<Record<string, Raw>>
  readonly failing?: readonly string[]
}

/** The API, answering each request by its operation name. */
function answer({ analysis = {}, failing = [] }: Answers) {
  graphqlQuery.mockImplementation(async (query: string, _variables: Raw, options: { readonly operationName: string }) => {
    const { operationName } = options
    if (failing.includes(operationName)) throw new Error(`${operationName} failed`)
    if (operationName === 'ProcurementSupplierDirect') return { procurementDirectAcquisitions: { items: [] } }
    return { ...emptyAnalysis(query), ...(operationName === 'ProcurementSupplierNames' ? { labels: [] } : {}), ...(analysis[operationName] ?? {}) }
  })
}

const calls = (operationName: string) => graphqlQuery.mock.calls.filter(([, , options]) => (options as { operationName: string }).operationName === operationName)
const call = (operationName: string) => calls(operationName)[0]

beforeEach(() => {
  vi.setSystemTime(TODAY)
  graphqlQuery.mockReset()
  fetchPrivateCompanyProfile.mockReset()
  fetchPrivateCompanyProfile.mockResolvedValue(companyProfile({ cui: '103029862', legalName: 'HYDROSTROY AD' }))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the fields', () => {
  it('scopes a complete year by the year, and compares with the whole year before', () => {
    const fields = supplierFigureFields('9813902', periodOf(LATEST, LATEST, null))
    expect(fields.find((field) => field.alias === 'direct')?.scope).toEqual({ supplierCui: '9813902', year: LATEST, grain: 'direct_acquisition' })
    expect(fields.find((field) => field.alias === 'directPrev')?.scope).toEqual({ supplierCui: '9813902', year: LATEST - 1, grain: 'direct_acquisition' })
  })

  it('scopes the year in progress through its cutoff, and compares it with nothing', () => {
    const period = periodOf(PART, LATEST, { direct: `${PART}-06`, contract: `${PART}-05` })
    const fields = supplierFigureFields('9813902', period)
    expect(fields.find((field) => field.alias === 'direct')?.scope).toEqual({ supplierCui: '9813902', from: `${PART}-01`, to: `${PART}-05`, grain: 'direct_acquisition' })
    expect(fields.some((field) => field.alias === 'directPrev')).toBe(false)
    expect(supplierKeyFields('9813902', period)[0]?.scope).toMatchObject({ from: `${PART}-01`, to: `${PART}-05` })
    expect(supplierFigureFields('9813902', periodOf(PART, LATEST, null)).some((field) => field.alias === 'directPrev')).toBe(false)
  })

  it('tells a withheld code by the echo of the supplier it answered for, never by empty figures (PROC-DG0B)', () => {
    const stats = (canonicalScope?: string | null) => ({ blocks: [{ recordCount: '0', withValueCount: '0', valueAwardedSum: null, ...(canonicalScope === undefined ? {} : { meta: { canonicalScope } }) }] })
    expect(echoWithholds(stats('supplierCui=withheld&grain=direct_acquisition&year=2025'), '37443961')).toBe(true)
    expect(echoWithholds(stats('supplierCui=37443961&grain=direct_acquisition&year=2025'), '37443961')).toBe(false)
    // No echo, an echo naming no supplier, or no answer at all: nothing said.
    expect(echoWithholds(stats(), '37443961')).toBe(false)
    expect(echoWithholds(stats(null), '37443961')).toBe(false)
    expect(echoWithholds(stats('grain=direct_acquisition&year=2025'), '37443961')).toBe(false)
    expect(echoWithholds(undefined, '37443961')).toBe(false)
    expect(supplierFigureFields('37443961', periodOf(LATEST, LATEST, null)).find((field) => field.alias === 'direct')?.withScope).toBe(true)
  })

  it('reads no contract-award field: the awards are read apart, in the browser (PROC-KB0Z step 1)', () => {
    const period = periodOf(LATEST, LATEST, null)
    const fields = [...supplierKeyFields('9813902', period), ...supplierFigureFields('9813902', period), ...supplierCategoryFields('9813902', period)]
    expect(fields.length).toBeGreaterThan(0)
    expect(fields.every((field) => (field.scope as { readonly grain?: string }).grain === 'direct_acquisition')).toBe(true)
  })
})

describe('fetchProcurementSupplier', () => {
  it('sends no contract-award and no legacy read: the profile is the direct purchases and the registry (PROC-KB0Z step 1)', async () => {
    answer({ analysis: { ProcurementSupplierFigures: { direct: { blocks: [{ recordCount: '7', withValueCount: '7', valueAwardedSum: '700' }] } } } })
    const profile = await fetchProcurementSupplier('103029862', LATEST)
    expect(profile).toMatchObject({ name: 'Hydrostroy AD', partial: false, direct: { count: 7 }, period: { kind: 'year', year: LATEST, through: null } })
    const names = new Set(graphqlQuery.mock.calls.map(([, , options]) => (options as { operationName: string }).operationName))
    for (const gone of ['ProcurementSupplierRows', 'ProcurementSupplierPartners', 'ProcurementSupplierPlaces']) expect(names.has(gone)).toBe(false)
    for (const [query, , options] of graphqlQuery.mock.calls) {
      expect(query as string).not.toMatch(/procurementContracts?\(|contract_award/)
      expect(options).not.toHaveProperty('legacy')
    }
  })

  it('names the firm by the registry, and weighs it in its largest clients’ own purchases', async () => {
    fetchPrivateCompanyProfile.mockResolvedValue(companyProfile({ cui: '9813902', legalName: 'COSTALEX CONSTRUCT SRL' }))
    answer({
      analysis: {
        ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540313', '1', '491597', '0.1')] }] },
        ProcurementSupplierWeights: {
          w0: { blocks: [{ recordCount: '9', withValueCount: '9', valueAwardedSum: '1695162' }] },
          f0: [{ rankedBy: 'value', buckets: [top('9813902', '1', '491597')] }],
        },
        ProcurementSupplierNames: {
          labels: [
            { cui: '9813902', canonicalName: 'COSTALEX CONSTRUCT SRL', status: 'named' },
            { cui: '4540313', canonicalName: 'GRADINITA NR 1 OTOPENI', status: 'named' },
          ],
        },
      },
    })
    const profile = await fetchProcurementSupplier('9813902', LATEST)
    expect(profile.name).toBe('Costalex Construct SRL')
    expect(profile.names.get('4540313')).toBe('Gradinita Nr 1 Otopeni')
    expect(profile.weights.get('4540313')?.first).toBe(true)
    expect(profile.weights.get('4540313')?.share).toBeCloseTo(0.29, 2)
  })

  it('names an institution the spine cannot from the release’s purchase between the two (PROC-001: not the legacy list)', async () => {
    answer({
      analysis: {
        ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540054', '2', '663935', '0.13')] }] },
        ProcurementSupplierNames: { labels: [{ cui: '103029862', canonicalName: 'HYDROSTROY AD', status: 'named' }, { cui: '4540054', canonicalName: null, status: 'placeholder' }] },
        ProcurementSupplierDirectNames: { n0: { items: [{ buyer: { fiscalCode: '4540054', name: 'LICEUL TEORETIC IOAN PETRUS OTOPENI' } }] } },
      },
    })
    const profile = await fetchProcurementSupplier('103029862', LATEST)
    expect(profile.names.get('4540054')).toBe('Liceul Teoretic Ioan Petrus Otopeni')
    expect(call('ProcurementSupplierDirectNames')?.[1]).toEqual({ n0: { supplierFiscalCode: '103029862', buyerFiscalCode: '4540054' } })
    expect(call('ProcurementSupplierDirectNames')?.[0]).toContain('procurementDaPurchases(filter: $n0')
    expect(call('ProcurementSupplierDirectNames')?.[2]).not.toHaveProperty('legacy')
  })

  it('sends the names fallback under the publication its codes were read under, a cold start included (D6)', async () => {
    const { noteKey, resetNewestKeyForTests } = await import('@/lib/disclosure-key')
    resetNewestKeyForTests()
    try {
      answer({
        analysis: {
          ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540054', '2', '663935', '0.13')] }] },
          ProcurementSupplierNames: { labels: [{ cui: '103029862', canonicalName: 'HYDROSTROY AD', status: 'named' }, { cui: '4540054', canonicalName: null, status: 'placeholder' }] },
          ProcurementSupplierDirectNames: { n0: { items: [{ buyer: { fiscalCode: '4540054', name: 'LICEUL TEORETIC IOAN PETRUS OTOPENI' } }] } },
        },
      })
      // The first answer with codes establishes the publication: the fallback goes under it, not under the nothing seen before.
      const answered = graphqlQuery.getMockImplementation()
      graphqlQuery.mockImplementation(async (query: string, variables: Raw, options: { readonly operationName: string }) => {
        if (options.operationName === 'ProcurementSupplierKeys') noteKey('2026-11-19T03:10:00.123456Z')
        return answered?.(query, variables, options)
      })
      const profile = await fetchProcurementSupplier('103029862', LATEST)
      expect((call('ProcurementSupplierDirectNames')?.[2] as { readonly disclosureSeen?: string | null }).disclosureSeen).toBe('2026-11-19T03:10:00.123456Z')
      expect(profile.names.get('4540054')).toBe('Liceul Teoretic Ioan Petrus Otopeni')
    } finally {
      resetNewestKeyForTests()
    }
  })

  it('sends the names fallback under the publication seen before any code was read (D6)', async () => {
    const { noteKey, resetNewestKeyForTests } = await import('@/lib/disclosure-key')
    resetNewestKeyForTests()
    noteKey('2026-11-19T03:10:00.123456Z')
    try {
      answer({
        analysis: {
          ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540054', '2', '663935', '0.13')] }] },
          ProcurementSupplierNames: { labels: [{ cui: '103029862', canonicalName: 'HYDROSTROY AD', status: 'named' }, { cui: '4540054', canonicalName: null, status: 'placeholder' }] },
          ProcurementSupplierDirectNames: { n0: { items: [{ buyer: { fiscalCode: '4540054', name: 'LICEUL TEORETIC IOAN PETRUS OTOPENI' } }] } },
        },
      })
      await fetchProcurementSupplier('103029862', LATEST)
      expect((call('ProcurementSupplierDirectNames')?.[2] as { readonly disclosureSeen?: string | null }).disclosureSeen).toBe('2026-11-19T03:10:00.123456Z')
    } finally {
      resetNewestKeyForTests()
    }
  })

  it('maps each institution to its own alias: two unnamed buyers, two filters, two names', async () => {
    answer({
      analysis: {
        ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540054', '2', '663935', '0.13'), top('4540313', '1', '1000', '0.01')] }] },
        ProcurementSupplierNames: {
          labels: [
            { cui: '103029862', canonicalName: 'HYDROSTROY AD', status: 'named' },
            { cui: '4540054', canonicalName: null, status: 'placeholder' },
            { cui: '4540313', canonicalName: null, status: 'placeholder' },
          ],
        },
        ProcurementSupplierDirectNames: {
          n0: { items: [{ buyer: { fiscalCode: '4540054', name: 'LICEUL TEORETIC IOAN PETRUS OTOPENI' } }] },
          n1: { items: [{ buyer: { fiscalCode: '4540313', name: 'GRADINITA NR 1 OTOPENI' } }] },
        },
      },
    })
    const profile = await fetchProcurementSupplier('103029862', LATEST)
    expect(profile.names.get('4540054')).toBe('Liceul Teoretic Ioan Petrus Otopeni')
    expect(profile.names.get('4540313')).toBe('Gradinita Nr 1 Otopeni')
    expect(call('ProcurementSupplierDirectNames')?.[1]).toEqual({
      n0: { supplierFiscalCode: '103029862', buyerFiscalCode: '4540054' },
      n1: { supplierFiscalCode: '103029862', buyerFiscalCode: '4540313' },
    })
    const query = call('ProcurementSupplierDirectNames')?.[0] as string
    expect(query).toContain('n0: procurementDaPurchases(filter: $n0, pageSize: 1)')
    expect(query).toContain('n1: procurementDaPurchases(filter: $n1, pageSize: 1)')
  })

  it('leaves an institution unnamed when the release serves no name for it', async () => {
    answer({
      analysis: {
        ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540054', '2', '663935', '0.13')] }] },
        ProcurementSupplierNames: { labels: [{ cui: '103029862', canonicalName: 'HYDROSTROY AD', status: 'named' }, { cui: '4540054', canonicalName: null, status: 'placeholder' }] },
        ProcurementSupplierDirectNames: { n0: { items: [{ buyer: { fiscalCode: '4540054', name: '  ' } }] } },
      },
    })
    const profile = await fetchProcurementSupplier('103029862', LATEST)
    expect(profile.names.has('4540054')).toBe(false)
  })

  it('builds the years from the months', async () => {
    answer({ analysis: { ProcurementSupplierFigures: { directMonthsValue: series({ '2019-01': '100', '2019-02': '50' }), directMonthsCount: series({ '2019-01': '2', '2019-02': '1' }) } } })
    const profile = await fetchProcurementSupplier('9813902', LATEST)
    expect(profile.directYears).toEqual([{ year: 2019, value: 150, count: 3 }])
  })

  it('keeps the months as read, for the months grid and the typical year', async () => {
    answer({ analysis: { ProcurementSupplierFigures: { directMonthsValue: series({ '2019-02': '50', '2019-01': '100' }), directMonthsCount: series({ '2019-01': '2', '2019-03': '1' }) } } })
    const profile = await fetchProcurementSupplier('9813902', LATEST)
    expect(profile.directMonths).toEqual([
      { month: '2019-01', value: 100, count: 2 },
      { month: '2019-02', value: 50, count: null },
      { month: '2019-03', value: null, count: 1 },
    ])
  })

  it('reads the institutions per year since 2018 in a request of its own, the year in progress through the cutoff', async () => {
    answer({ analysis: { ProcurementSupplierBuyerYears: { buyersByYear: series({ '2020': '7', '2019': '4' }) } } })
    const profile = await fetchProcurementSupplier('9813902', LATEST)
    expect(profile.buyersByYear).toEqual([
      { year: 2019, count: 4 },
      { year: 2020, count: 7 },
    ])
    expect(calls('ProcurementSupplierBuyerYears')).toHaveLength(1)
    const [query, variables] = call('ProcurementSupplierBuyerYears') as [string, Raw]
    expect(query).toContain('bucket: year, measure: distinctAuthorities')
    const scope = variables.buyersByYear as { readonly from: string; readonly to: string }
    expect(scope).toMatchObject({ supplierCui: '9813902', grain: 'direct_acquisition', from: '2018-01' })
    // Never past the year in progress, nor before the last complete year.
    expect(scope.to >= `${LATEST}-12` && scope.to <= `${PART}-12`).toBe(true)
  })

  it('stays whole, without the chart, when the institutions per year cannot be read or answer something else', async () => {
    answer({ failing: ['ProcurementSupplierBuyerYears'] })
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ buyersByYear: null, partial: false })
    answer({ analysis: { ProcurementSupplierBuyerYears: { buyersByYear: 'nonsense' } } })
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ buyersByYear: null, partial: false })
  })

  it('gives the institutions per year their own short deadline: a read that hangs leaves a whole profile, long before the caller’s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    answer({})
    const answered = graphqlQuery.getMockImplementation()!
    let aborted: unknown = null
    graphqlQuery.mockImplementation((query: string, variables: Raw, options: { readonly operationName: string; readonly signal?: AbortSignal }) =>
      options.operationName === 'ProcurementSupplierBuyerYears'
        ? new Promise((_, reject) => options.signal?.addEventListener('abort', () => reject((aborted = options.signal?.reason))))
        : answered(query, variables, options),
    )
    // The caller's own signal never fires: the server render's deadline is not what ends the read.
    const caller = new AbortController()
    const read = fetchProcurementSupplier('103029862', LATEST, caller.signal)
    await vi.advanceTimersByTimeAsync(2_500)
    expect(await read).toMatchObject({ buyersByYear: null, partial: false })
    expect((aborted as { readonly name?: string } | null)?.name).toBe('TimeoutError')
    expect(caller.signal.aborted).toBe(false)
  })

  it('marks a code the API answers as withheld by its echo, and only such a code (PROC-DG0B)', async () => {
    const echoed = (canonicalScope: string | null) => ({
      ProcurementSupplierFigures: { direct: { blocks: [{ recordCount: '0', withValueCount: '0', valueAwardedSum: null, meta: { disclosureKey: 'k', canonicalScope } }] } },
    })
    answer({ analysis: echoed(`supplierCui=withheld&grain=direct_acquisition&year=${LATEST}`) })
    // The registry answered for the code side by side (the mock's HYDROSTROY AD): a withheld code is named by nothing.
    expect(await fetchProcurementSupplier('37443961', LATEST)).toMatchObject({ withheld: true, name: '37443961', registry: null, registryFailed: false })
    // Nor is it looked up among the names, once the figures' echo has said so.
    const lookups = graphqlQuery.mock.calls.filter(([, , options]) => (options as { readonly operationName: string }).operationName === 'ProcurementSupplierNames')
    expect(lookups.flatMap(([, variables]) => (variables as { readonly cuis: readonly string[] }).cuis)).not.toContain('37443961')
    // Nor by the spine's label for it, read with the institutions' names: nothing the server seeds carries the name.
    answer({
      analysis: {
        ...echoed(`supplierCui=withheld&grain=direct_acquisition&year=${LATEST}`),
        ProcurementSupplierNames: { labels: [{ cui: '37443961', canonicalName: 'HYDROSTROY SPINE NAME', status: 'named' }] },
      },
    })
    const seeded = await fetchProcurementSupplier('37443961', LATEST)
    expect(seeded.names.has('37443961')).toBe(false)
    const serialized = JSON.stringify(seeded, (_key, value: unknown) => (value instanceof Map ? [...value] : value))
    expect(serialized).not.toMatch(/hydrostroy/iu)
    expect(serialized).toContain('"withheld":true')
    // The figures' request asks for the echo on the period's stats.
    expect(call('ProcurementSupplierFigures')?.[0]).toMatch(/direct: procurementStats\(scope: \$direct\) \{ blocks \{[^}]*meta \{ disclosureKey canonicalScope \}/)
    answer({ analysis: echoed(`supplierCui=37443961&grain=direct_acquisition&year=${LATEST}`) })
    const shown = await fetchProcurementSupplier('37443961', LATEST)
    expect(shown).not.toHaveProperty('withheld')
    expect(shown).toMatchObject({ name: 'Hydrostroy AD', registry: expect.objectContaining({ legalName: 'HYDROSTROY AD' }) })
  })

  it('stays whole without the registry’s record of a foreign firm, and goes partial when the registry fails', async () => {
    answer({})
    fetchPrivateCompanyProfile.mockResolvedValue(null)
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ partial: false, registryFailed: false })
    // The page shows none of the company's public money: it is not asked for.
    expect(fetchPrivateCompanyProfile.mock.calls.map(([cui, , options]) => [cui, options])).toEqual([['103029862', { publicMoney: false }]])
    fetchPrivateCompanyProfile.mockRejectedValue(new Error('registry down'))
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ partial: true, registry: null, registryFailed: true })
  })

  it('says the name was not read when the registry has no record and the labels fail, or the other way round', async () => {
    answer({ failing: ['ProcurementSupplierNames'] })
    fetchPrivateCompanyProfile.mockResolvedValue(null)
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ name: '103029862', nameUnread: true })
    answer({ analysis: { ProcurementSupplierNames: { labels: [] } } })
    fetchPrivateCompanyProfile.mockRejectedValue(new Error('registry down'))
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ name: '103029862', nameUnread: true })
    // Both answered: nothing names it.
    fetchPrivateCompanyProfile.mockResolvedValue(null)
    expect((await fetchProcurementSupplier('103029862', LATEST)).nameUnread).toBeUndefined()
  })

  it('goes partial, not failing, when a follow-up fails; fails when a first read does', async () => {
    answer({ failing: ['ProcurementSupplierNames'] })
    expect((await fetchProcurementSupplier('103029862', LATEST)).partial).toBe(true)
    // The categories serve one sentence of the head's: without them the figures stand, and no category is said.
    answer({ failing: ['ProcurementSupplierCategories'] })
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ partial: true, directCategories: [] })
    answer({ failing: ['ProcurementSupplierFigures'] })
    await expect(fetchProcurementSupplier('103029862', LATEST)).rejects.toThrow('ProcurementSupplierFigures failed')
  })

  describe('on the server, where a page has a limit', () => {
    const realWindow = globalThis.window
    // The cutoff is kept between reads, and one test leaves it unanswered.
    const forgetCutoff = async () => (await import('./procurement-cutoff')).forgetProcurementCutoff(LATEST)
    beforeEach(async () => {
      await forgetCutoff()
      Reflect.deleteProperty(globalThis, 'window')
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })
    afterEach(async () => {
      await forgetCutoff()
      Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
    })
    const SOLD: Record<string, Raw> = {
      ProcurementSupplierKeys: { directClients: [{ rankedBy: 'value', buckets: [top('4540313', '1', '491597', '0.1')] }] },
      ProcurementSupplierFigures: {
        direct: { blocks: [{ recordCount: '7', withValueCount: '7', valueAwardedSum: '700', meta: { canonicalScope: 'supplierCui=103029862' } }] },
        directMonthsCount: series(months(LATEST, '1')),
        spanClients: [{ rankedBy: 'value', buckets: [top('4540313', '1', '491597', '0.1')] }],
      },
      ProcurementSupplierNames: { labels: [{ cui: '103029862', canonicalName: 'HYDROSTROY SPINE', status: 'named' }] },
    }
    const page = () => withDeadline(undefined, 6_000)
    /** The API with one read that never answers until it is stopped. */
    const lateFor = (operationName: string) => {
      const answered = graphqlQuery.getMockImplementation()!
      graphqlQuery.mockImplementation((query: string, variables: Raw, options: { readonly operationName: string; readonly signal?: AbortSignal }) =>
        options.operationName === operationName
          ? new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true }))
          : answered(query, variables, options),
      )
    }

    it.each(['ProcurementCutoff', 'ProcurementSupplierNames', 'ProcurementSupplierWeights', 'ProcurementSupplierSpanYears'])('a late %s costs the page its answer, not the page', async (operationName) => {
      answer({ analysis: SOLD })
      lateFor(operationName)
      const reading = fetchProcurementSupplier('103029862', LATEST, page())
      await vi.advanceTimersByTimeAsync(3_000)
      const profile = await reading
      expect(profile).toMatchObject({ name: 'Hydrostroy AD', partial: true, direct: { count: 7 } })
      expect(profile).not.toHaveProperty('nameUnread')
    })

    it('a late company registry leaves the firm its label, which may take as long as the page itself', async () => {
      answer({ analysis: SOLD })
      fetchPrivateCompanyProfile.mockImplementation(() => new Promise(() => undefined))
      const answered = graphqlQuery.getMockImplementation()!
      graphqlQuery.mockImplementation(async (query: string, variables: Raw, options: { readonly operationName: string }) => {
        if (options.operationName === 'ProcurementSupplierNames') await new Promise((resolve) => setTimeout(resolve, 3_000))
        return answered(query, variables, options)
      })
      const reading = fetchProcurementSupplier('103029862', LATEST, page())
      await vi.advanceTimersByTimeAsync(5_900)
      expect(await reading).toMatchObject({ name: 'Hydrostroy Spine', registryFailed: true, partial: true })
    })

    /** The firm's name as handed over by a profile that fails. */
    const namedWithout = async (operationName: string, analysis: Record<string, Raw>) => {
      answer({ analysis, failing: [operationName] })
      let who: Promise<unknown> = Promise.resolve('never handed over')
      await expect(fetchProcurementSupplier('103029862', LATEST, page(), (reading) => (who = reading))).rejects.toThrow(`${operationName} failed`)
      return who
    }

    it.each(['ProcurementSupplierKeys', 'ProcurementSupplierFigures'])('says who the firm is, and that it sold directly, when %s cannot be read', async (operationName) => {
      await expect(namedWithout(operationName, SOLD)).resolves.toEqual({ name: 'Hydrostroy AD', soldDirectly: true })
      fetchPrivateCompanyProfile.mockResolvedValue(null)
      await expect(namedWithout(operationName, SOLD)).resolves.toEqual({ name: 'Hydrostroy Spine', soldDirectly: true })
    })

    it('says a firm with no direct purchase sold none, so its awards are asked about', async () => {
      await expect(namedWithout('ProcurementSupplierKeys', { ProcurementSupplierKeys: {} })).resolves.toEqual({ name: 'Hydrostroy AD', soldDirectly: false })
    })

    it('gives no name when the figures’ echo says another code, or when they are unread and no client is listed (PROC-DG0B)', async () => {
      const echoed = { ProcurementSupplierFigures: { direct: { blocks: [{ recordCount: '0', withValueCount: '0', valueAwardedSum: null, meta: { canonicalScope: 'supplierCui=withheld' } }] } } }
      await expect(namedWithout('ProcurementSupplierKeys', echoed)).resolves.toBeNull()
      await expect(namedWithout('ProcurementSupplierFigures', {})).resolves.toBeNull()
    })
  })

  it('reads the year in progress through the cutoff', async () => {
    // Past the kept national read of the tests before.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 60 * 60 * 1000)
    answer({
      analysis: {
        ProcurementCutoff: {
          nationalDirectMonths: series({ ...months(LATEST, '160000'), ...months(PART, '150000', 6) }),
          nationalAwardMonths: series({ ...months(LATEST, '3000'), ...months(PART, '3000', 5) }),
        },
      },
    })
    const profile = await fetchProcurementSupplier('103029862', PART)
    expect(profile).toMatchObject({ period: { kind: 'year', year: PART, through: `${PART}-05` }, partial: false })
    expect((call('ProcurementSupplierFigures')?.[1] as Raw).direct).toMatchObject({ from: `${PART}-01`, to: `${PART}-05` })
  })

  it('goes partial when the cutoff cannot be read, whatever the year: the chart’s year in progress hangs on it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 2 * 60 * 60 * 1000)
    answer({ failing: ['ProcurementCutoff'] })
    expect(await fetchProcurementSupplier('103029862', PART)).toMatchObject({ period: { through: null }, partial: true, directPrev: null })
    // A complete year still reads whole, with its comparison.
    expect(await fetchProcurementSupplier('103029862', LATEST)).toMatchObject({ period: { through: null }, partial: true, cutoff: { direct: null, contract: null } })
    expect(call('ProcurementSupplierFigures')?.[1]).toMatchObject({ direct: { year: PART } })
  })

  it('reads the last twelve months through the cutoff, against the twelve before; their institutions through the ranking, a floor at a hundred', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 3 * 60 * 60 * 1000)
    const clients = (count: number, rest = '0') => [
      { rankedBy: 'count', buckets: [...Array.from({ length: count }, (_, index) => top(String(1000 + index), '1', null)), { key: null, kind: 'other', recordCount: rest, withValueCount: rest, valueSum: null, shareOfScope: null }] },
    ]
    answer({
      analysis: {
        ProcurementCutoff: {
          nationalDirectMonths: series({ ...months(LATEST, '160000'), ...months(PART, '150000', 6) }),
          nationalAwardMonths: series({ ...months(LATEST, '3000'), ...months(PART, '3000', 5) }),
        },
        ProcurementSupplierFigures: { directBuyers: clients(7) },
      },
    })
    const profile = await fetchProcurementSupplier('9813902', 'recent')
    expect(profile).toMatchObject({ period: { kind: 'recent', from: `${LATEST}-06`, through: `${PART}-05` }, direct: { clients: 7, clientsAtLeast: false } })
    const figures = call('ProcurementSupplierFigures')?.[1] as Raw
    expect(figures.direct).toMatchObject({ from: `${LATEST}-06`, to: `${PART}-05` })
    expect(figures.directPrev).toMatchObject({ from: `${LATEST - 1}-06`, to: `${LATEST}-05` })
    expect(call('ProcurementSupplierFigures')?.[0]).toContain('directBuyers: procurementBreakdown(scope: $directBuyers, dimension: authority, topN: 100, rankBy: count)')
    // Past the ranking's hundred, the rest of the records are other institutions': a floor. Exactly a hundred is a hundred.
    answer({ analysis: { ProcurementSupplierFigures: { directBuyers: clients(100, '629') } } })
    expect((await fetchProcurementSupplier('8971726', 'recent')).direct).toMatchObject({ clients: 100, clientsAtLeast: true })
    answer({ analysis: { ProcurementSupplierFigures: { directBuyers: clients(100) } } })
    expect((await fetchProcurementSupplier('8971726', 'recent')).direct).toMatchObject({ clients: 100, clientsAtLeast: false })
  })

  it('fails when the reader leaves, even while a read it cannot cancel is still out', async () => {
    const controller = new AbortController()
    answer({})
    fetchPrivateCompanyProfile.mockImplementation(() => new Promise(() => undefined))
    const read = fetchProcurementSupplier('103029862', LATEST, controller.signal)
    controller.abort(new Error('left'))
    await expect(read).rejects.toThrow('left')
  })

  it('leaves no rejection unhandled when the reader leaves while the last twelve months wait for the cutoff', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    const { forgetProcurementCutoff } = await import('./procurement-cutoff')
    forgetProcurementCutoff(LATEST)
    const controller = new AbortController()
    // The cutoff never answers and the registry read cannot be cancelled: the reader leaves while both wait.
    graphqlQuery.mockImplementation((_query: string, _variables: unknown, options: { readonly operationName: string }) =>
      options.operationName === 'ProcurementCutoff' ? new Promise(() => undefined) : Promise.reject(new Error('unexpected')),
    )
    fetchPrivateCompanyProfile.mockImplementation(() => new Promise(() => undefined))
    const read = fetchProcurementSupplier('103029862', 'recent', controller.signal)
    controller.abort(new Error('left'))
    await expect(read).rejects.toThrow('left')
    await new Promise((resolve) => setTimeout(resolve, 0))
    process.off('unhandledRejection', unhandled)
    forgetProcurementCutoff(LATEST)
    expect(unhandled).not.toHaveBeenCalled()
  })
})

describe('fetchProcurementSupplierDirect', () => {
  it('reads the year’s largest direct purchases by the firm from the analysis records, counted ones only', async () => {
    const party = (cui: string, name: string, displayKind: string) => ({ cui, name, displayName: null, displayKind })
    graphqlQuery.mockResolvedValue({
      l: {
        meta: { disclosureKey: 'off' },
        items: [
          { id: 'd1', date: '2025-12-16', title: 'STATIE POMPARE APE PLUVIALE', cpvLabel: null, authority: party('4364446', 'ORASUL OTOPENI', 'authority'), supplier: party('9813902', 'COSTALEX', 'company'), valueRon: '899122.00' },
          { id: 'd2', date: '2025-12-17', title: null, cpvLabel: null, authority: party('4364446', 'ORASUL OTOPENI', 'authority'), supplier: party('9813902', 'COSTALEX', 'company'), valueRon: null },
        ],
      },
    })
    const records = await fetchProcurementSupplierDirect('9813902', LATEST, 8)
    expect(records.map((record) => [record.id, record.value, record.title])).toEqual([['d1', 899_122, 'Statie pompare ape pluviale']])
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({ s: { supplierCui: '9813902', year: LATEST, grain: 'direct_acquisition' } })
  })
})

describe('showsDirectPurchases (root ruling 2026-11-22 under 22a47bb2)', () => {
  it('a profile with direct purchases (years or clients) names its firm beside them; one without does not', async () => {
    const { showsDirectPurchases } = await import('./procurement-supplier-api')
    expect(showsDirectPurchases({ directYears: [{ year: 2025 }], directClients: { rows: [] } })).toBe(true)
    expect(showsDirectPurchases({ directYears: [], directClients: { rows: [{ cui: '4267117' }] } })).toBe(true)
    expect(showsDirectPurchases({ directYears: [], directClients: { rows: [] } })).toBe(false)
  })
})
