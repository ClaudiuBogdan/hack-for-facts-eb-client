import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { newestKey, noteKey } from '@/lib/disclosure-key'
import { NO_NAMES } from '../lib/direct-purchase-model'
import { rawReleaseDetail, rawReleaseItem, SERVED_TEXT, NATURAL_PERSON, BUYER, COMPANY } from '../lib/direct-purchase-release.fixture'
import { fetchReleasePurchase, resetDaReleaseForTests } from './procurement-da-release-api'
import { fetchReleaseAround } from './procurement-da-release-around'

const state = vi.hoisted(() => ({ enabled: true, query: vi.fn() }))
vi.mock('../lib/purchase-records-search', () => ({ get PURCHASE_RECORDS_IN_SEARCH() { return state.enabled } }))
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: state.query,
}))
vi.mock('./procurement-direct-purchase-api', () => ({ readNames: () => Promise.resolve(NO_NAMES) }))

const key = rawReleaseDetail().dataAsOf
const meta = { disclosureKey: key }
const line = rawReleaseItem({ name: 'Paper', nameWithheld: null })
const detail = { ...rawReleaseDetail({ ...SERVED_TEXT, indexing: 'OPEN', indexingKey: 'release/rule-1' }, [line]), meta }
const { purchase, dataAsOf } = detail
const read = () => fetchReleasePurchase(purchase.purchaseId)
const around = () => fetchReleaseAround({ supplierCui: '1', authorityCui: '2', dataAsOf, day: '2026-01-01' }, 2, undefined, newestKey())
const page = { dataAsOf, meta, items: [purchase] }
const pages = { all: { dataAsOf, meta, total: 1, totalCapped: false }, newer: page, older: page }

beforeEach(() => {
  state.query.mockReset()
  state.enabled = true
  resetDaReleaseForTests()
  noteKey(key)
})

describe('selection on a purchase and the rows it displays', () => {
  it('keeps the original documents and ignores unsolicited fields while disabled', async () => {
    state.enabled = false
    state.query.mockResolvedValueOnce({ procurementDaPurchase: detail }).mockResolvedValueOnce(pages)
    expect((await read())?.searchClearedUnder).toBeUndefined()
    expect((await around()).searchSnapshot).toBeUndefined()
    for (const [document] of state.query.mock.calls) expect(document).not.toContain('indexing')
  })

  it('reads the decision on the same request and checks both sides of the band', async () => {
    state.query.mockResolvedValueOnce({ procurementDaPurchase: detail }).mockResolvedValueOnce({
      ...pages, older: { ...page, items: [{ ...purchase, indexing: 'CLOSED' }, { ...purchase, titleWithheld: 'withheld' }] },
    })
    expect((await read())?.searchClearedUnder).toBe('release/rule-1')
    const result = await around()
    expect(result.searchSnapshot).toBe(true)
    expect(result.newer[0]?.searchClearedUnder).toBe('release/rule-1')
    expect(result.older.some((row) => row.searchClearedUnder)).toBe(false)
    expect(state.query.mock.calls.map(([doc]) => String(doc).match(/indexing indexingKey/gu)?.length)).toEqual([1, 2])
    for (const [doc] of state.query.mock.calls) expect(doc).not.toContain('indexingReason')
  })

  it.each([undefined, null, '', 'CLOSED', 'open', 'UNKNOWN', true])('rejects %s without losing the page', async (indexing) => {
    state.query.mockResolvedValueOnce({ procurementDaPurchase: { ...detail, purchase: { ...purchase, indexing } } })
    const record = await read()
    expect(record?.id).toBe(purchase.purchaseId)
    expect(record?.searchClearedUnder).toBeUndefined()
  })

  it.each([undefined, null, '', '  ', 42])('ignores OPEN without a usable key (%s)', async (indexingKey) => {
    const row = { ...purchase, indexingKey }
    state.query.mockResolvedValueOnce({ procurementDaPurchase: { ...detail, purchase: row } })
      .mockResolvedValueOnce({ ...pages, newer: { ...page, items: [row] } })
    const record = await read()
    expect(record?.id).toBe(purchase.purchaseId)
    expect(record?.searchClearedUnder).toBeUndefined()
    expect((await around()).newer[0]?.searchClearedUnder).toBeUndefined()
  })

  it('requires matching metadata, parties and all lines', async () => {
    for (const change of [
      { dataAsOf: '2026-11-18T02:00:00.123456Z' },
      { meta: undefined }, { meta: { disclosureKey: key + '0' } },
      { purchase: { ...purchase, buyer: NATURAL_PERSON } }, { purchase: { ...purchase, supplier: NATURAL_PERSON } },
      { purchase: { ...purchase, buyer: { ...BUYER, partyId: null } } },
      { purchase: { ...purchase, supplier: { ...COMPANY, partyId: ' ' } } },
      { purchase: { ...purchase, titleWithheld: '' } }, { purchase: { ...purchase, descriptionWithheld: 'other' } },
      { items: [line, { ...line, nameWithheld: 'other' }] }, { items: [{ ...line, unitWithheld: 'other' }] },
    ]) {
      state.query.mockResolvedValueOnce({ procurementDaPurchase: { ...detail, ...change } })
      expect((await read())?.searchClearedUnder).toBeUndefined()
    }
  })

  it('does not clear a different publication or release even if the band is empty', async () => {
    for (const alias of ['all', 'newer', 'older'] as const) {
      state.query.mockResolvedValueOnce({ ...pages, [alias]: { ...pages[alias], meta: undefined } })
      expect((await around()).searchSnapshot).toBeUndefined()
    }
    const empty = { ...page, items: [], dataAsOf: 'other' }
    state.query.mockResolvedValueOnce({ all: { ...pages.all, dataAsOf: 'other' }, newer: empty, older: empty })
    expect((await around()).searchSnapshot).toBeUndefined()
  })

  it('handles both missing fields across aliases, without retrying unrelated validation failures', async () => {
    const errors = ['indexing', 'indexingKey'].map((field) => ({ message: `Cannot query field "${field}" on type "ProcurementDaPurchase".` }))
    state.query.mockRejectedValueOnce(new GraphQLRequestError('validation', { graphQLErrors: [...errors, ...errors] })).mockResolvedValueOnce(pages)
    expect((await around()).searchSnapshot).toBeUndefined()
    expect(state.query.mock.calls[1]?.[0]).not.toContain('indexing')
    const mixed = new GraphQLRequestError('validation', { graphQLErrors: [...errors, { message: 'Unexpected selection' }] })
    state.query.mockRejectedValueOnce(mixed)
    await expect(read()).rejects.toBe(mixed)
    expect(state.query).toHaveBeenCalledTimes(3)
  })

  it.each(['indexing', 'indexingKey'])('supports servers missing %s without opening the page', async (field) => {
    const unsupported = new GraphQLRequestError('validation', { graphQLErrors: [{ message: `Cannot query field "${field}" on type "ProcurementDaPurchase".` }] })
    state.query.mockRejectedValueOnce(unsupported).mockResolvedValueOnce({ procurementDaPurchase: detail })
    const record = await read()
    expect(record?.id).toBe(purchase.purchaseId)
    expect(record?.searchClearedUnder).toBeUndefined()
    expect(state.query.mock.calls[1]?.[0]).not.toContain('indexing')
    const failed = new GraphQLRequestError('other')
    state.query.mockRejectedValueOnce(failed)
    await expect(read()).rejects.toBe(failed)
    expect(state.query).toHaveBeenCalledTimes(3)
  })
})
