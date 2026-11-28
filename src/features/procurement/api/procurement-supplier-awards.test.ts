import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { homeYear } from '../lib/home-model'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: (...args: unknown[]) => graphqlQuery(...args),
}))
// SEAP's cutoff: fixed here, so the period and the year in progress are known.
const cutoff = vi.hoisted(() => ({ value: { direct: null as string | null, contract: null as string | null } }))
vi.mock('./procurement-cutoff', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./procurement-cutoff')>()),
  readCutoffOutcome: () => Promise.resolve({ cutoff: cutoff.value, build: '1', failed: false }),
}))

const { fetchSupplierContractAwards, fetchSupplierContractAwardTotals, supplierAwardYears } = await import('./procurement-supplier-awards')
const { CaRecordsOffError, CaSnapshotMismatchError, CaTotalsOffError } = await import('./procurement-contract-award-api')

const LATEST = homeYear()
const PART = LATEST + 1
const CUI = '14837428'
const AS_OF = '2026-11-28T09:00:00Z'

type Raw = Record<string, unknown>

const window = (from: string, to: string | null) => ({ floor: '2021-01-01', from, to })
const counts = (recordCount: number, asOf = AS_OF) => ({ dataAsOf: asOf, disclosureKey: asOf, window: window(`${LATEST}-01-01`, `${LATEST}-12-31`), recordCount, valuedCount: recordCount, identityReviewCount: 0, undatedCount: 0 })
const item = (id: string) => ({
  recordId: id,
  contractKind: 'ordinary',
  valueKind: 'awarded',
  additive: true,
  status: 'awarded',
  amountLei: '1000.00',
  nativeAmount: null,
  currency: 'RON',
  flags: [],
  awardDay: `${LATEST}-03-26`,
  title: null,
  cpvCode: null,
  winnerCount: 1,
  winners: [{ order: 1, displayKind: 'company', fiscalCode: CUI, name: 'CONSTRUCT TEST SRL', disclosed: true }],
  buyer: { fiscalCode: '2665900', displayKind: 'authority', name: 'COMPANIA DE APA', countyCode: 'BC' },
})
const page = (ids: readonly string[], total: number, hasMore: boolean, asOf = AS_OF) => ({
  dataAsOf: asOf,
  disclosureKey: asOf,
  window: window(`${LATEST}-01-01`, `${LATEST}-12-31`),
  items: ids.map(item),
  page: 1,
  pageSize: 50,
  total,
  hasMore,
  depthLimited: false,
})

/** The first request's answer: the summary, every year alias asked, the first page. */
function first(variables: Raw, records: ReturnType<typeof page>, asOf = AS_OF, yearAsOf = asOf): Raw {
  const raw: Raw = { summary: { ...counts(records.total, asOf), winner: { order: null, displayKind: 'company', fiscalCode: CUI, name: 'CONSTRUCT TEST SRL', disclosed: true } }, records }
  for (const key of Object.keys(variables)) {
    const alias = /^(y\d+)From$/u.exec(key)?.[1]
    if (alias) raw[alias] = counts(2, yearAsOf)
  }
  return raw
}

const ids = (count: number, prefix = 'r') => Array.from({ length: count }, (_, index) => `${prefix}${index}`)
const calls = (name: string) => graphqlQuery.mock.calls.filter(([, , options]) => (options as { operationName: string }).operationName === name)

beforeEach(() => {
  graphqlQuery.mockReset()
  cutoff.value = { direct: `${PART}-06`, contract: `${PART}-05` }
})

describe('supplierAwardYears', () => {
  it('counts the newest six years, the year in progress through the cutoff, and not at all without one', () => {
    const years = supplierAwardYears(LATEST, { direct: `${PART}-06`, contract: `${PART}-05` })
    expect(years.map((entry) => entry.year)).toEqual([PART - 5, PART - 4, PART - 3, PART - 2, PART - 1, PART])
    expect(years[5]).toEqual({ year: PART, from: `${PART}-01-01`, to: `${PART}-05-31` })
    expect(supplierAwardYears(LATEST, null)[5]).toEqual({ year: PART, from: `${PART}-01-01`, to: null })
  })
})

describe('fetchSupplierContractAwards', () => {
  it('asks the period’s counts, six years’ and the largest fifty in one request, by amount, and maps them', async () => {
    graphqlQuery.mockImplementation(async (_query: string, variables: Raw) => first(variables, page(ids(3), 3, false)))
    const read = await fetchSupplierContractAwards(CUI, LATEST)
    expect(read.kind).toBe('found')
    if (read.kind !== 'found') return
    expect(read.awards.picture).toMatchObject({ count: 3, scanned: 3, complete: true })
    expect(read.awards.years).toHaveLength(6)
    const [query, variables, options] = graphqlQuery.mock.calls[0] as [string, Raw, Raw]
    expect(options).toMatchObject({ operationName: 'ProcurementSupplierAwards' })
    expect(options).not.toHaveProperty('legacy')
    expect(variables).toMatchObject({ code: CUI, from: `${LATEST}-01-01`, to: `${LATEST}-12-31`, y5From: `${PART}-01-01`, y5To: `${PART}-05-31` })
    expect(query).toContain('sort: amountDesc, page: 1, pageSize: 50')
    expect((query.match(/procurementContractAwardWinnerSummary\(/gu) ?? []).length).toBe(7)
    expect(calls('ProcurementSupplierAwardsMore')).toHaveLength(0)
  })

  it('reads a second page only when the first is full and there is more, on the same snapshot', async () => {
    graphqlQuery.mockImplementation(async (_query: string, variables: Raw, options: { operationName: string }) =>
      options.operationName === 'ProcurementSupplierAwardsMore' ? { records: { ...page(ids(50, 's'), 140, true), page: 2 } } : first(variables, page(ids(50), 140, true)),
    )
    const read = await fetchSupplierContractAwards(CUI, LATEST)
    if (read.kind !== 'found') throw new Error('not found')
    expect(read.awards.picture).toMatchObject({ count: 140, scanned: 100, complete: false })
    expect(calls('ProcurementSupplierAwardsMore').map(([, variables]) => (variables as Raw).page)).toEqual([2])
  })

  it('drops a second page read on another snapshot rather than mix two', async () => {
    graphqlQuery.mockImplementation(async (_query: string, variables: Raw, options: { operationName: string }) =>
      options.operationName === 'ProcurementSupplierAwardsMore' ? { records: page(ids(50, 's'), 140, true, '2026-11-28T10:00:00Z') } : first(variables, page(ids(50), 140, true)),
    )
    const read = await fetchSupplierContractAwards(CUI, LATEST)
    if (read.kind !== 'found') throw new Error('not found')
    expect(read.awards.picture.scanned).toBe(50)
  })

  it('reads once more when its fields disagree on the snapshot, and fails on a second disagreement', async () => {
    let reads = 0
    graphqlQuery.mockImplementation(async (_query: string, variables: Raw) => {
      reads += 1
      return first(variables, page(ids(1), 1, false), AS_OF, reads === 1 ? '2026-11-28T08:00:00Z' : AS_OF)
    })
    expect((await fetchSupplierContractAwards(CUI, LATEST)).kind).toBe('found')
    expect(reads).toBe(2)
    graphqlQuery.mockImplementation(async (_query: string, variables: Raw) => first(variables, page(ids(1), 1, false), AS_OF, '2026-11-28T08:00:00Z'))
    await expect(fetchSupplierContractAwards(CUI, LATEST)).rejects.toBeInstanceOf(CaSnapshotMismatchError)
  })

  it('says none for a code the API does not list, and asks nothing for one not in its form', async () => {
    graphqlQuery.mockRejectedValue(new GraphQLRequestError('x', { graphQLErrors: [{ message: 'No published contract awards for this supplier code.', extensions: { code: 'NOT_FOUND' } }] }))
    expect(await fetchSupplierContractAwards(CUI, LATEST)).toEqual({ kind: 'missing' })
    graphqlQuery.mockReset()
    expect(await fetchSupplierContractAwards('0123', LATEST)).toEqual({ kind: 'missing' })
    expect(graphqlQuery).not.toHaveBeenCalled()
  })

  it('says the API serves none now as such', async () => {
    graphqlQuery.mockRejectedValue(new GraphQLRequestError('x', { graphQLErrors: [{ message: 'contract awards are off', extensions: { code: 'SERVICE_UNAVAILABLE' } }] }))
    await expect(fetchSupplierContractAwards(CUI, LATEST)).rejects.toBeInstanceOf(CaRecordsOffError)
  })

  it('reads the last twelve months through the cutoff, as the profile does', async () => {
    graphqlQuery.mockImplementation(async (_query: string, variables: Raw) => first(variables, page(ids(1), 1, false)))
    await fetchSupplierContractAwards(CUI, 'recent')
    expect(graphqlQuery.mock.calls[0]?.[1]).toMatchObject({ from: `${LATEST}-06-01`, to: `${PART}-05-31` })
  })
})

describe('fetchSupplierContractAwardTotals', () => {
  const answer = (notes: readonly { key: string }[]) => ({
    totals: [
      {
        id: 'supplier-contract-awards',
        totals: [{ valueKind: 'awarded', sumLei: '0', recordCount: '0' }],
        included: { valueKinds: [] },
        notes,
        explanation: { textRo: 'ro', textEn: 'en' },
      },
    ],
  })

  it('asks the money build for the firm’s own sum, per value kind', async () => {
    graphqlQuery.mockResolvedValue(answer([]))
    expect((await fetchSupplierContractAwardTotals({ cui: CUI, from: '2025-01-01', to: '2025-12-31' })).kind).toBe('figures')
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({
      requests: [
        {
          id: 'supplier-contract-awards',
          filters: { procurementKinds: ['contract_award'], supplierCode: CUI, from: '2025-01-01', to: '2025-12-31' },
          valueKinds: ['awarded', 'modification_change', 'framework_ceiling'],
        },
      ],
    })
  })

  it('says withheld, never zero, when the build gives the firm no id', async () => {
    graphqlQuery.mockResolvedValue(answer([{ key: 'withheld_d6' }]))
    expect(await fetchSupplierContractAwardTotals({ cui: CUI, from: '2025-01-01', to: '2025-12-31' })).toEqual({ kind: 'withheld' })
  })

  it('says the money not served now as such, a null field included', async () => {
    graphqlQuery.mockResolvedValue({ totals: null })
    await expect(fetchSupplierContractAwardTotals({ cui: CUI, from: '2025-01-01', to: '2025-12-31' })).rejects.toBeInstanceOf(CaTotalsOffError)
  })
})
