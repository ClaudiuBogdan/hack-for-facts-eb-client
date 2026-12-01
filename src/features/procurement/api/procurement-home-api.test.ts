import { beforeEach, describe, expect, it, vi } from 'vitest'
// The switches: direct purchases' supplier figures readable unless a test says otherwise.
const supplierFigures = vi.hoisted(() => ({ open: true }))
vi.mock('./procurement-da-release-status', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./procurement-da-release-status')>()),
  disclosureVersion: () => Promise.resolve('off:-:nod6:-'),
  daSupplierReads: () => Promise.resolve({ figures: supplierFigures.open, places: false, known: true }),
}))

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))

const { AWARD_PARTIES_DEADLINE_MS, awardPartiesQuery, fetchGroupedContracts, fetchProcurementHomeAwards, fetchProcurementHomeNational, fetchProcurementHomeRecentDirect, jointShareFromTotals, jointTotalsRequests, mapProcurementHomeCategories } = await import('./procurement-home-api')
const { procurementHomeJointResponseSchema } = await import('./graphql/procurement-home-queries')
const { GraphQLRequestError } = await import('@/lib/graphql/graphql-client')
const { consortiumLede } = await import('../lib/home-text')
const { procurementHomeCategoriesQuery, procurementHomeCategoriesResponseSchema } = await import('./graphql/procurement-home-queries')

const series = (points: Record<string, string | null>) => [{ points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })) }]
const breakdown = (rankedBy: string, buckets: readonly { key: string | null; kind?: string; displayKind?: string | null; displayName?: string | null; recordCount?: string; valueSum?: string | null; shareOfScope?: string | null }[], withheld?: string | null) => [
  {
    rankedBy,
    buckets: buckets.map((bucket) => ({ kind: 'top', recordCount: '0', valueSum: null, shareOfScope: null, ...bucket })),
    valueWithheldAssociationSum: withheld ?? null,
  },
]
/** A totals answer for one request: its awarded total, and its joint wins when there are some (PROC-006). */
const totalsAnswer = (id: string, sumLei: string | null, jointLei?: string | null) => ({
  id,
  totals: sumLei === undefined ? [] : [{ valueKind: 'awarded', sumLei }],
  disclosures: [
    { key: 'withheld_supplier', valueKind: 'awarded', valueLei: '999' },
    ...(jointLei === undefined ? [] : [{ key: 'joint_win', valueKind: 'awarded', valueLei: jointLei }]),
  ],
})
const jointTotals = (national: [string, string?], roads0: [string, string?] = ['80', '60'], roads1: [string, string?] = ['20', '15']) => [
  totalsAnswer('national', ...national),
  totalsAnswer('roads0', ...roads0),
  totalsAnswer('roads1', ...roads1),
]
const stats = (recordCount: string | null, withValueCount: string | null, valueAwardedSum: string | null) => ({ blocks: [{ recordCount, withValueCount, valueAwardedSum }] })

function nationalResponse() {
  return {
    awards: stats('39539', '28839', '103594626884.40'),
    frameworks: stats('88105', '0', null),
    direct: stats('2014671', '2011031', '17993943804.96'),
    awardsBuyerCount: series({ '2025': '3446' }),
    directBuyerCount: series({ '2025': '14660' }),
    awardsSellerCount: series({ '2025': '8614' }),
    directSellerCount: series({ '2025': '93119' }),
    directYearValue: series({ '2019': '9052652725.93', '2025': '17993943804.96' }),
    directYearCount: series({ '2019': '1627228', '2025': '2014671' }),
    awardsMonthCount: series({ '2025-01': '4000', '2025-02': '4000', '2025-03': '4000', '2026-01': '3000', '2026-02': '100' }),
    directMonthCount: series({ '2025-01': '100', '2025-02': '100', '2025-03': '100', '2026-01': '90', '2026-02': '80', '2026-03': '10' }),
    directMonthValue: series({ '2025-01': '1000', '2025-02': '1000', '2025-03': '1000', '2026-01': '900', '2026-02': '800', '2026-03': '100' }),
    awardsBuyers: breakdown('count', [{ key: '1590120', recordCount: '1985', valueSum: '119300000', shareOfScope: '0.05' }]),
    directBuyers: breakdown('value', [{ key: '1590120', recordCount: '7293', valueSum: '93900000', shareOfScope: '0.005' }]),
    directSellers: breakdown('value', [{ key: '11805367', displayKind: 'company', recordCount: '44181', valueSum: '68800000', shareOfScope: '0.004' }]),
    procedures: breakdown('count', [{ key: 'Licitatie deschisa', recordCount: '17524', valueSum: '72791764938.30', shareOfScope: '0.443' }]),
    awardsCounties: breakdown('count', [{ key: 'B', recordCount: '10729', valueSum: '60260000000' }, { key: null, kind: 'unknown', recordCount: '985' }]),
    directCounties: breakdown('value', [{ key: 'CJ', recordCount: '108940', valueSum: '783700000' }]),
  }
}

interface HomeAnswers {
  readonly national?: unknown
  /** The share's totals request: its answer, or the error the transport throws for it. */
  readonly joint?: unknown
  readonly names?: unknown
}

/** The API, answering each of the front door's requests by its operation name (the totals request starts first). */
function answerHome({ national = nationalResponse(), joint = { joint: jointTotals(['103594626884.40', '54297167559.00']) }, names = { authorities: [], suppliers: [] } }: HomeAnswers = {}) {
  graphqlQuery.mockImplementation(async (_document: string, _variables: unknown, options?: { readonly operationName: string }) => {
    if (!options) throw new Error('every request names its operation')
    if (options.operationName === 'ProcurementHomeJoint') {
      if (joint instanceof Error) throw joint
      return joint
    }
    return options.operationName === 'ProcurementHomeNational' ? national : names
  })
}
const callOf = (operationName: string) => graphqlQuery.mock.calls.find(([, , options]) => (options as { operationName: string }).operationName === operationName) as [string, Record<string, unknown>] | undefined

describe('fetchProcurementHomeNational', () => {
  // A block body: a function returned from a hook is run as its cleanup, and the mock now answers.
  beforeEach(() => {
    graphqlQuery.mockReset()
  })

  it('a direct-purchase seller is named by its bucket’s gated name, whatever the spine says (DA-009)', async () => {
    answerHome({ national: { ...nationalResponse(), directSellers: breakdown('value', [{ key: '11805367', displayKind: 'company', displayName: 'Dedeman SRL', recordCount: '44181', valueSum: '68800000', shareOfScope: '0.004' }]) } })
    const read = await fetchProcurementHomeNational(2025)
    expect(read.directSellers?.rows[0]?.label).toBe('Dedeman SRL')
    expect(callOf('ProcurementHomeNational')?.[0]).toContain('displayName')
  })

  it('reads the national picture, then names the ranked parties in one bounded request', async () => {
    answerHome({
      names: {
        authorities: [{ cui: '1590120', canonicalName: 'REGIA NATIONALA A PADURILOR ROMSILVA RA', status: 'named' }],
        suppliers: [{ cui: '11805367', canonicalName: null, status: 'placeholder' }],
      },
    })
    const read = await fetchProcurementHomeNational(2025)

    const variables = callOf('ProcurementHomeNational')?.[1] as Record<string, Record<string, unknown>>
    expect(variables.awards).toEqual({ grain: 'contract', recordKind: 'contract_award', year: 2025 })
    expect(variables.frameworks).toEqual({ grain: 'contract', recordKind: 'framework_agreement', frameworkRole: 'framework_ceiling', year: 2025 })
    expect(variables.directYears).toEqual({ grain: 'direct_acquisition', from: '2019-01', to: '2026-12' })
    // One CUI asked once, whatever the rankings it is in. DA-009: no direct-purchase supplier is looked up.
    expect(callOf('ProcurementPartyNames')?.[1]).toMatchObject({ authorityCuis: ['1590120'], supplierCuis: [], includeSuppliers: false })

    expect(read.contract).toEqual({ count: 39_539, valued: 28_839, value: 103_594_626_884.4, buyers: 3_446, suppliers: 8_614 })
    expect(read.frameworks).toBe(88_105)
    expect(read.buyers.direct.rows[0]).toMatchObject({ label: 'Regia Nationala a Padurilor Romsilva RA', count: 7_293, value: 93_900_000 })
    // DA-009: a company with no gated name on its bucket shows its code, said as missing from the registry.
    expect(read.directSellers?.rows[0]?.label).toBe('CUI 11805367 (denumire indisponibilă în registrul firmelor)')
    expect(read.buyers.contract.rankedBy).toBe('count')
    // The joint wins' money over the year's awarded money, from totals; withheld suppliers' money is never added (PROC-006).
    expect(read.consortium).toEqual({ joint: 54_297_167_559, total: 103_594_626_884.4 })
    expect(read.roadsConsortium).toEqual({ joint: 75, total: 100 })
    // The totals go in a request of their own: the national year and each roads prefix, awarded ordinary and call-off contracts.
    expect(callOf('ProcurementHomeJoint')?.[1]).toEqual({ joint: jointTotalsRequests(2025) })
    expect(jointTotalsRequests(2025)).toEqual([
      { id: 'national', filters: { procurementKinds: ['contract_award'], contractKinds: ['ordinary', 'call_off'], from: '2025-01-01', to: '2025-12-31' }, valueKinds: ['awarded'] },
      { id: 'roads0', filters: { procurementKinds: ['contract_award'], contractKinds: ['ordinary', 'call_off'], from: '2025-01-01', to: '2025-12-31', cpvPrefix: '45233' }, valueKinds: ['awarded'] },
      { id: 'roads1', filters: { procurementKinds: ['contract_award'], contractKinds: ['ordinary', 'call_off'], from: '2025-01-01', to: '2025-12-31', cpvPrefix: '45221' }, valueKinds: ['awarded'] },
    ])
    // No supplier breakdown, and no totals field, rides the national request.
    expect(callOf('ProcurementHomeNational')?.[0]).not.toMatch(/scope: \$awards, dimension: supplier/)
    expect(callOf('ProcurementHomeNational')?.[0]).not.toContain('procurementTotals')
    expect(read.counties.contract).toEqual([{ code: 'B', value: 60_260_000_000, count: 10_729 }])
    expect(read.cutoff).toEqual({ contract: '2026-01', direct: '2026-02' })
    expect(read.directYears.map((point) => point.year)).toEqual([2019, 2025])
    // The year in progress would only count through its cutoff month; the series here has none of 2026.
  })

  it('with D6 enforced and the release off, reads no direct supplier ranking or count, and says so', async () => {
    supplierFigures.open = false
    try {
      const { directSellers: _sellers, directSellerCount: _count, ...withoutSuppliers } = nationalResponse()
      answerHome({ national: withoutSuppliers })
      const read = await fetchProcurementHomeNational(2025)
      expect(callOf('ProcurementHomeNational')?.[1]).toMatchObject({ withDirectSuppliers: false })
      expect(read.directSellers).toBeNull()
      expect(read.direct.suppliers).toBeNull()
    } finally {
      supplierFigures.open = true
    }
  })

  it('says the live 2025 share from totals: 64% nationally (PROC-006)', async () => {
    // Server dev, 29 November 2026: joint_win 4,824 records, 63.59% of the awarded ordinary and call-off money.
    answerHome({ joint: { joint: jointTotals(['183529365875.60', '116709357216.77'], ['55000000000', '48000000000'], ['5173576502.47', '4855452005.46']) } })
    const read = await fetchProcurementHomeNational(2025)
    expect(read.consortium).toEqual({ joint: 116_709_357_216.77, total: 183_529_365_875.6 })
    expect(consortiumLede(read, read.roadsConsortium)).toMatch(/^64% din valoarea contractelor atribuite în 2025 a mers la asocieri de firme; la drumuri, 88%\. /)
  })

  it('keeps the national figures when the totals request fails, and says no share, never 0%', async () => {
    // The transport throws on any field error (a busy totals read: data.joint null beside an error at ["joint"]),
    // and a server without the field fails the request at validation: either way, only the share goes unsaid.
    for (const failure of [
      new GraphQLRequestError('GraphQL errors: busy', { graphQLErrors: [{ message: 'busy', path: ['joint'], extensions: { code: 'SERVICE_UNAVAILABLE', retryAfterSeconds: 5 } }] }),
      new GraphQLRequestError('GraphQL errors: Cannot query field', { graphQLErrors: [{ message: 'Cannot query field "procurementTotals" on type "Query".', locations: [{ line: 2, column: 5 }] }] }),
      { joint: null },
    ]) {
      graphqlQuery.mockReset()
      answerHome({ joint: failure })
      const read = await fetchProcurementHomeNational(2025)
      expect(read).toMatchObject({ consortium: null, roadsConsortium: null })
      expect(read.contract.count).toBe(39_539)
    }
  })

  it('keeps nothing when a newer publication is seen while the totals run (D6)', async () => {
    const { noteKey, resetNewestKeyForTests, StaleDisclosureError } = await import('@/lib/disclosure-key')
    resetNewestKeyForTests()
    noteKey('2026-11-26T11:34:06.658728Z')
    try {
      let release: () => void = () => undefined
      const landed = new Promise<void>((resolve) => {
        release = resolve
      })
      graphqlQuery.mockImplementation(async (_document: string, _variables: unknown, options?: { readonly operationName: string }) => {
        if (options?.operationName === 'ProcurementHomeJoint') {
          await landed
          // After the national read has landed and named its publication (a macrotask: past its microtasks).
          await new Promise((resolve) => setTimeout(resolve, 0))
          // A newer publication, seen by another request of the process while the totals ran.
          noteKey('2026-11-29T10:00:00.000000Z')
          return { joint: jointTotals(['100', '40']) }
        }
        if (options?.operationName === 'ProcurementHomeNational') {
          release()
          return nationalResponse()
        }
        return { authorities: [], suppliers: [] }
      })
      await expect(fetchProcurementHomeNational(2025)).rejects.toBeInstanceOf(StaleDisclosureError)
      // No names lookup is sent for the stale rankings.
      expect(callOf('ProcurementPartyNames')).toBeUndefined()
    } finally {
      resetNewestKeyForTests()
    }
  })

  it('gives the totals a deadline of their own: a stalled totals read leaves the share unsaid, the figures read', async () => {
    vi.useFakeTimers()
    try {
      graphqlQuery.mockImplementation((_document: string, _variables: unknown, options?: { readonly operationName: string; readonly signal?: AbortSignal }) => {
        if (options?.operationName === 'ProcurementHomeJoint') {
          // Never answers; fails only when its signal aborts.
          return new Promise((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(options.signal?.reason)))
        }
        return Promise.resolve(options?.operationName === 'ProcurementHomeNational' ? nationalResponse() : { authorities: [], suppliers: [] })
      })
      const read = fetchProcurementHomeNational(2025)
      await vi.advanceTimersByTimeAsync(2_500)
      await expect(read).resolves.toMatchObject({ consortium: null, roadsConsortium: null, contract: { count: 39_539 } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('says no roads share when a prefix has no answer', async () => {
    answerHome({ joint: { joint: jointTotals(['100', '40']).slice(0, 2) } })
    expect(await fetchProcurementHomeNational(2025)).toMatchObject({ consortium: { joint: 40, total: 100 }, roadsConsortium: null })
  })

  it('keeps an unknown count unknown', async () => {
    answerHome({ national: { ...nationalResponse(), awards: stats(null, null, null), awardsBuyerCount: series({}) } })
    const read = await fetchProcurementHomeNational(2025)
    expect(read.contract.count).toBeNull()
    expect(read.contract.buyers).toBeNull()
  })
})

describe('mapProcurementHomeCategories', () => {
  it('builds the categories for both populations, with no supplier breakdown among its reads', () => {
    const read = mapProcurementHomeCategories(procurementHomeCategoriesResponseSchema.parse({
      awardsDivisions: breakdown('value', [{ key: '45', recordCount: '10', valueSum: '100' }]),
      awards_c45: breakdown('value', [{ key: '45230000', recordCount: '10', valueSum: '100' }]),
      awards_k4523: breakdown('value', [{ key: '45233000', recordCount: '10', valueSum: '100' }]),
      directDivisions: breakdown('value', [{ key: '71', recordCount: '5', valueSum: '50' }]),
    }))
    expect(read.contract.map((row) => [row.category.key, row.value])).toEqual([['drumuri', 100]])
    expect(read.direct.map((row) => [row.category.key, row.value])).toEqual([['proiectare', 50]])
    expect(procurementHomeCategoriesQuery()).not.toContain('dimension: supplier')
  })
})

describe('jointShareFromTotals', () => {
  const answers = (...entries: ReturnType<typeof totalsAnswer>[]) => procurementHomeJointResponseSchema.shape.joint.parse(entries)

  it('reads joint_win over the awarded total; its absence is a zero; withheld suppliers are never added', () => {
    expect(jointShareFromTotals(answers(totalsAnswer('national', '100', '30')), 'national')).toEqual({ joint: 30, total: 100 })
    expect(jointShareFromTotals(answers(totalsAnswer('national', '100')), 'national')).toEqual({ joint: 0, total: 100 })
  })

  it('says nothing without the request’s answer, its awarded total, or with joint money unknown', () => {
    expect(jointShareFromTotals(answers(totalsAnswer('roads0', '100', '30')), 'national')).toBeNull()
    expect(jointShareFromTotals(answers(totalsAnswer('national', null, '30')), 'national')).toBeNull()
    expect(jointShareFromTotals(answers(totalsAnswer('national', '100', null)), 'national')).toBeNull()
    expect(jointShareFromTotals(answers({ ...totalsAnswer('national', '100', '30'), totals: [{ valueKind: 'modification_change', sumLei: '100' }] }), 'national')).toBeNull()
    expect(jointShareFromTotals(null, 'national')).toBeNull()
  })
})

// The buyer page's largest contracts read through it (the front door's lists are not read: PROC-KB0Z).
describe('fetchGroupedContracts', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('reads the filter’s awards and groups a consortium into one contract', async () => {
    const item = (id: string, supplier: string, value = '6143000000') => ({
      id,
      contractNo: '101/1888',
      contractDate: '2025-03-31',
      title: null,
      cpvCode: '45233100',
      authority: { cui: '36727850', name: 'COMPANIA NATIONALA DE INVESTITII RUTIERE', displayName: null },
      supplier: { cui: supplier, name: supplier, displayName: null },
      value: { valueAccepted: true, valueRonComparable: value },
    })
    graphqlQuery.mockResolvedValueOnce({
      procurementContracts: {
        items: [item('1', 'TEHNOSTRADE S.R.L.'), item('2', 'SPEDITION UMB'), { ...item('3', 'X'), value: { valueAccepted: false, valueRonComparable: '999' } }],
      },
    })
    const contracts = await fetchGroupedContracts({ contractDate: { gte: '2025-01-01', lte: '2025-12-31' }, recordKind: { in: ['contract_award'] } }, 8, 'Test')
    const [, variables] = graphqlQuery.mock.calls[0] as [string, { filter: Record<string, unknown>; rows: number }]
    expect(variables.filter).toMatchObject({ contractDate: { gte: '2025-01-01', lte: '2025-12-31' }, recordKind: { in: ['contract_award'] } })
    expect(variables.rows).toBe(48)
    expect(contracts).toHaveLength(1)
    expect(contracts[0]?.winners.map((winner) => winner.name)).toEqual(['Spedition Umb', 'Tehnostrade S.R.L.'])
    expect(contracts[0]?.buyer.name).toBe('Compania Nationala de Investitii Rutiere')
  })

  const row = (id: string, contractNo: string, value: number) => ({
    id,
    contractNo,
    contractDate: '2025-03-31',
    title: null,
    cpvCode: '45233100',
    authority: { cui: '1', name: 'CNAIR', displayName: null },
    supplier: { cui: id, name: `Firma ${id}`, displayName: null },
    value: { valueAccepted: true, valueRonComparable: String(value) },
  })
  const page = (items: readonly ReturnType<typeof row>[]) => ({ procurementContracts: { items } })

  it('reads on while a full page ends inside a consortium, and keeps only whole contracts', async () => {
    // 1 row per page: page 1 ends on a contract whose other member may follow.
    graphqlQuery
      .mockResolvedValueOnce(page(Array.from({ length: 6 }, (_, index) => row(`a${index}`, 'A', 900))))
      .mockResolvedValueOnce(page([row('a6', 'A', 900), row('b', 'B', 500), row('c', 'C', 400), row('d', 'D', 300), row('e', 'E', 200), row('f', 'F', 100)]))
    const contracts = await fetchGroupedContracts({ contractDate: { gte: '2025-01-01', lte: '2025-12-31' }, recordKind: { in: ['contract_award'] } }, 1, 'Test')
    expect(graphqlQuery).toHaveBeenCalledTimes(2)
    expect(graphqlQuery.mock.calls.map(([, variables]) => (variables as { page: number }).page)).toEqual([1, 2])
    expect(contracts).toHaveLength(1)
    expect(contracts[0]?.winners).toHaveLength(7)
  })

  it('fails instead of claiming no contracts when every page read ends in one tie', async () => {
    graphqlQuery.mockResolvedValue(page(Array.from({ length: 6 }, (_, index) => row(`t${index}`, `T${index}`, 700))))
    await expect(fetchGroupedContracts({ contractDate: { gte: '2025-01-01', lte: '2025-12-31' }, recordKind: { in: ['contract_award'] } }, 1, 'Test')).rejects.toThrow('no contract is whole')
    expect(graphqlQuery).toHaveBeenCalledTimes(3)
    expect(graphqlQuery.mock.calls.map(([, variables]) => (variables as { page: number }).page)).toEqual([1, 2, 3])
  })
})

describe('fetchProcurementHomeRecentDirect', () => {
  beforeEach(() => graphqlQuery.mockReset())

  it('reads the month’s records from the analysis, by the value its figures sum; counted ones only; a withheld title named by its category', async () => {
    const item = (id: string, valueRon: string | null, fields: Record<string, unknown> = {}) => ({
      id,
      date: '2026-05-03',
      title: 'Servicii de proiectare',
      cpvLabel: null,
      authority: { cui: '1', name: 'PRIMARIA', displayName: null, displayKind: 'authority' },
      supplier: { cui: '2', name: 'FIRMA', displayName: null, displayKind: 'company' },
      valueRon,
      ...fields,
    })
    graphqlQuery.mockResolvedValueOnce({
      l: {
        meta: { disclosureKey: 'off' },
        items: [
          item('a'.repeat(64), '270000'),
          item('b', '1000', { title: null, cpvLabel: 'Servicii de arhitectură', supplier: { cui: null, name: null, displayName: null, displayKind: 'natural_person' } }),
          item('c', null),
        ],
      },
    })
    const records = await fetchProcurementHomeRecentDirect('2026-05', 8)
    const [query, variables] = graphqlQuery.mock.calls[0] as [string, { s: Record<string, unknown> }]
    expect(query).toContain('procurementRecords(scope: $s, sort: value_desc, page: 1, pageSize: 8)')
    expect(variables.s).toEqual({ from: '2026-05', to: '2026-05', grain: 'direct_acquisition' })
    expect(records.map((record) => [record.id, record.value, record.title])).toEqual([
      ['a'.repeat(64), 270_000, 'Servicii de proiectare'],
      ['b', 1000, 'Servicii de arhitectură'],
    ])
    expect(records[1]?.winners).toEqual([{ cui: null, name: '', withheld: true }])
  })
})

describe('fetchProcurementHomeAwards', () => {
  const party = (cui: string | null, name: string | null, displayKind: string | null) => ({ cui, name, displayName: null, displayKind })
  const item = (id: string, valueRon: string | null, supplier = party(null, null, null), fields: Record<string, unknown> = {}) => ({
    id,
    date: '2025-05-14',
    title: 'Autostrada',
    displayTitle: null,
    cpvLabel: null,
    authority: party('16054368', 'CNAIR', 'authority'),
    supplier,
    valueRon,
    detailsAvailable: true,
    ...fields,
  })
  const records = (items: readonly unknown[]) => ({ l: { total: '111550', items, meta: { answerability: 'served', disclosureKey: null } } })
  const winner = (fiscalCode: string | null, name: string, displayKind = 'company') => ({ order: 1, displayKind, fiscalCode, name, disclosed: null, country: null })

  beforeEach(() => graphqlQuery.mockReset())

  it('reads the analytics records of the months by value, then the winners of the rows the list names none on', async () => {
    graphqlQuery.mockResolvedValueOnce(records([item('joint', '6626404001.00'), item('solo', '2143133821.64', party('16601724', 'Porr Construct SRL', 'company'))]))
    graphqlQuery.mockResolvedValueOnce({ a0: { record: { recordId: 'joint', winnerCount: 2, winners: [winner('1', 'A SRL'), winner('2', 'B SRL')], buyer: null } } })
    const awards = await fetchProcurementHomeAwards({ from: '2025-01', to: '2025-12' }, 8)
    const [, variables, options] = graphqlQuery.mock.calls[0] as [string, Record<string, unknown>, { operationName: string }]
    expect(options.operationName).toBe('AnalyticsRecords')
    expect(variables).toEqual({ s: { grain: 'contract', recordKind: 'contract_award', from: '2025-01', to: '2025-12' }, build: null, sort: 'value_desc', page: 1, pageSize: 8 })
    const [query, parties] = graphqlQuery.mock.calls[1] as [string, Record<string, unknown>]
    expect(query).toBe(awardPartiesQuery(1))
    expect(parties).toEqual({ r0: 'joint' })
    expect(awards.rows.map((row) => [row.id, row.joint, row.winners?.length])).toEqual([
      ['joint', true, 2],
      ['solo', false, 1],
    ])
  })

  it('keeps the rows when the winners’ read fails: no winner named, no association said', async () => {
    graphqlQuery.mockResolvedValueOnce(records([item('joint', '100')]))
    graphqlQuery.mockRejectedValueOnce(new GraphQLRequestError('GraphQL errors: not found', { graphQLErrors: [{ message: 'not found', extensions: { code: 'NOT_FOUND' } }] }))
    const awards = await fetchProcurementHomeAwards({ from: '2026-10', to: '2026-10' }, 8)
    expect(awards.rows).toHaveLength(1)
    expect(awards.rows[0]).toMatchObject({ winners: null, joint: false })
  })

  it('asks nothing more when the list names every winner', async () => {
    graphqlQuery.mockResolvedValueOnce(records([item('solo', '100', party('16601724', 'Porr Construct SRL', 'company'))]))
    await fetchProcurementHomeAwards({ from: '2026-10', to: '2026-10' }, 8)
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('lists the newest first, without amounts, and says so, when the API refuses the value order', async () => {
    graphqlQuery.mockRejectedValueOnce(new GraphQLRequestError('GraphQL errors: sort', { graphQLErrors: [{ message: 'sort', extensions: { code: 'INVALID_INPUT', field: 'sort' } }] }))
    // The money withheld: the date-ordered rows carry no value.
    graphqlQuery.mockResolvedValueOnce(records([item('solo', null, party('16601724', 'Porr Construct SRL', 'company')), item('other', null, party('1', 'A SRL', 'company'))]))
    const awards = await fetchProcurementHomeAwards({ from: '2025-01', to: '2025-12' }, 8)
    expect((graphqlQuery.mock.calls[1] as [string, { sort: string }])[1].sort).toBe('date_desc')
    expect(awards.newestFirst).toBe(true)
    expect(awards.rows.map((row) => [row.id, row.value])).toEqual([
      ['solo', null],
      ['other', null],
    ])
  })

  it('says an abstaining list is unavailable, never none', async () => {
    graphqlQuery.mockResolvedValueOnce({ l: { total: null, items: [], meta: { answerability: 'abstained', disclosureKey: null } } })
    const awards = await fetchProcurementHomeAwards({ from: '2025-01', to: '2025-12' }, 8)
    expect(awards).toEqual({ rows: [], newestFirst: false, unavailable: true })
  })

  it('never waits on slow winners: past their own deadline the rows stand without them', async () => {
    vi.useFakeTimers()
    try {
      graphqlQuery.mockResolvedValueOnce(records([item('joint', '100')]))
      // The winners' read answers only when its signal aborts, as a fetch would.
      graphqlQuery.mockImplementationOnce(
        (_query: string, _variables: unknown, options: { signal?: AbortSignal }) =>
          new Promise((_, reject) => options.signal?.addEventListener('abort', () => reject(options.signal?.reason))),
      )
      const read = fetchProcurementHomeAwards({ from: '2026-10', to: '2026-10' }, 8)
      await vi.advanceTimersByTimeAsync(AWARD_PARTIES_DEADLINE_MS + 10)
      const awards = await read
      expect(awards.rows).toHaveLength(1)
      expect(awards.rows[0]).toMatchObject({ winners: null, joint: false })
    } finally {
      vi.useRealTimers()
    }
  })

  it('stands on the server too: a render deadline that passes during the winners leaves the rows', async () => {
    const controller = new AbortController()
    graphqlQuery.mockResolvedValueOnce(records([item('joint', '100')]))
    graphqlQuery.mockImplementationOnce(() => {
      controller.abort(new DOMException('Deadline of 2500 ms passed', 'TimeoutError'))
      return Promise.reject(controller.signal.reason)
    })
    const awards = await fetchProcurementHomeAwards({ from: '2025-01', to: '2025-12' }, 8, controller.signal)
    expect(awards.rows).toHaveLength(1)
  })

  it('fails when the caller gives up', async () => {
    const controller = new AbortController()
    graphqlQuery.mockResolvedValueOnce(records([item('joint', '100')]))
    graphqlQuery.mockImplementationOnce(() => {
      controller.abort()
      return Promise.reject(controller.signal.reason)
    })
    await expect(fetchProcurementHomeAwards({ from: '2025-01', to: '2025-12' }, 8, controller.signal)).rejects.toBeDefined()
  })

  it('asks every award in one request, within the API’s caps', () => {
    const query = awardPartiesQuery(8)
    expect(query.match(/procurementContractAward\(/gu)).toHaveLength(8)
    expect(query).toContain('a7: procurementContractAward(recordId: $r7)')
  })
})
