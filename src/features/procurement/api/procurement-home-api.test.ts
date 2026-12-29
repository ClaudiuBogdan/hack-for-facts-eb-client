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

const { AWARD_PARTIES_DEADLINE_MS, awardPartiesQuery, fetchGroupedContracts, fetchProcurementHomeAwards, fetchProcurementHomeMarks, fetchProcurementHomeNational, mapProcurementHomeCategories } = await import('./procurement-home-api')
const { GraphQLRequestError } = await import('@/lib/graphql/graphql-client')
const { procurementHomeCategoriesQuery, procurementHomeCategoriesResponseSchema } = await import('./graphql/procurement-home-queries')

const series = (points: Record<string, string | null>) => [{ points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })) }]
const breakdown = (rankedBy: string, buckets: readonly { key: string | null; kind?: string; displayKind?: string | null; displayName?: string | null; recordCount?: string; valueSum?: string | null; shareOfScope?: string | null }[], withheld?: string | null) => [
  {
    rankedBy,
    buckets: buckets.map((bucket) => ({ kind: 'top', recordCount: '0', valueSum: null, shareOfScope: null, ...bucket })),
    valueWithheldAssociationSum: withheld ?? null,
  },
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
    awardsCounties: breakdown('count', [{ key: 'B', recordCount: '10729', valueSum: '60260000000' }, { key: null, kind: 'unknown', recordCount: '985' }]),
    directCounties: breakdown('value', [{ key: 'CJ', recordCount: '108940', valueSum: '783700000' }]),
  }
}

interface HomeAnswers {
  readonly national?: unknown
  readonly names?: unknown
}

/** The API, answering each of the front door's requests by its operation name. */
function answerHome({ national = nationalResponse(), names = { authorities: [], suppliers: [] } }: HomeAnswers = {}) {
  graphqlQuery.mockImplementation(async (_document: string, _variables: unknown, options?: { readonly operationName: string }) => {
    if (!options) throw new Error('every request names its operation')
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
    expect(variables.directYears).toEqual({ grain: 'direct_acquisition', from: '2018-01', to: '2026-12' })
    // One CUI asked once, whatever the rankings it is in. DA-009: no direct-purchase supplier is looked up.
    expect(callOf('ProcurementPartyNames')?.[1]).toMatchObject({ authorityCuis: ['1590120'], supplierCuis: [], includeSuppliers: false })

    expect(read.contract).toEqual({ count: 39_539, valued: 28_839, value: 103_594_626_884.4, buyers: 3_446, suppliers: 8_614 })
    expect(read.frameworks).toBe(88_105)
    expect(read.buyers.direct.rows[0]).toMatchObject({ label: 'Regia Nationala a Padurilor Romsilva RA', count: 7_293, value: 93_900_000 })
    // DA-009: a company with no gated name on its bucket shows its code, said as missing from the registry.
    expect(read.directSellers?.rows[0]?.label).toBe('CUI 11805367 (denumire indisponibilă în registrul firmelor)')
    // The contract awards' buyers are asked by awarded value, and the rest of the scope is the API's own bucket.
    expect(callOf('ProcurementHomeNational')?.[0]).toMatch(/awardsBuyers: procurementBreakdown\(scope: \$awards, dimension: authority, topN: 10, rankBy: value\)/u)
    expect(callOf('ProcurementHomeNational')?.[0]).not.toContain('procedureType')
    // No totals request: the share won jointly is the supplier ranking's own bucket, read in the browser.
    expect(callOf('ProcurementHomeJoint')).toBeUndefined()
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

describe('fetchProcurementHomeMarks', () => {
  beforeEach(() => graphqlQuery.mockReset())

  const answer = (overrides: Record<string, unknown> = {}) => ({
    l: {
      total: '96123',
      meta: { answerability: 'answered', disclosureKey: 'off' },
      items: ['5500000000', null].map((valueRon, index) => ({
        id: `ca-${index}`,
        date: '2025-05-14',
        title: 'Autostrada',
        displayTitle: null,
        cpvLabel: null,
        authority: { cui: '16054368', name: 'CNAIR', displayName: null, displayKind: 'authority' },
        supplier: { cui: null, name: null, displayName: null, displayKind: null },
        valueRon,
        detailsAvailable: index === 0,
      })),
      ...overrides,
    },
  })

  it('reads a first page of the year’s contract awards by value, with how many the year has', async () => {
    graphqlQuery.mockResolvedValueOnce(answer())
    const marks = await fetchProcurementHomeMarks(2025)
    const [, variables] = graphqlQuery.mock.calls[0] as [string, Record<string, unknown>]
    expect(variables).toMatchObject({ s: { grain: 'contract', recordKind: 'contract_award', from: '2025-01', to: '2025-12' }, sort: 'value_desc', page: 1, pageSize: 50 })
    expect(marks).toEqual({
      total: 96_123,
      rows: [
        { id: 'ca-0', day: '2025-05-14', title: 'Autostrada', amount: 5_500_000_000 },
        { id: 'ca-1', day: '2025-05-14', title: 'Autostrada', amount: null, unlinked: true },
      ],
    })
  })

  it('draws nothing of an abstaining answer, nor of one with no total', async () => {
    graphqlQuery.mockResolvedValueOnce(answer({ meta: { answerability: 'abstained', disclosureKey: 'off' } }))
    expect(await fetchProcurementHomeMarks(2025)).toBeNull()
    graphqlQuery.mockResolvedValueOnce(answer({ total: null }))
    expect(await fetchProcurementHomeMarks(2025)).toBeNull()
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
