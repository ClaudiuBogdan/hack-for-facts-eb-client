import { describe, expect, it } from 'vitest'
import { parliamentBillsListResponseSchema, type RawBillsListRow } from './graphql/parliament-bills-list-queries'
import { buildBillsListFilter, mapBillsListRow } from './parliament-bills-list-api'

const raw: RawBillsListRow = {
  billKey: '23701',
  plxNumber: '785',
  plxYear: 2026,
  senateNumber: null,
  senateYear: null,
  title: 'Propunere legislativă X',
  finalLawNumber: null,
  finalLawYear: null,
  statusText: 'aviz/',
  billType: null,
  lastEventDate: '2026-12-07',
  lastEventDescription: 'prezentare în Biroul Permanent',
  objectOfRegulation: null,
  initiatorType: null,
  status: 'in_progress',
  initiativeKind: 'parliamentary',
  initiativeKindMethod: 'cdep_tip_initiativa_prefix',
}

function parse(row: RawBillsListRow) {
  return parliamentBillsListResponseSchema.parse({ parliamentBills: { total: 1, totalEstimated: false, bills: [row] } }).parliamentBills.bills[0]
}

describe('mapBillsListRow', () => {
  it('carries the served stage, the initiator and its rule, and the source’s stage words', () => {
    expect(mapBillsListRow(parse(raw))).toMatchObject({
      billId: '23701',
      number: 'PL-x 785/2026',
      status: 'in_progress',
      initiativeKind: 'parliamentary',
      initiativeKindMethod: 'cdep_tip_initiativa_prefix',
      sourceStatusText: 'aviz/',
      lastUpdatedAt: '2026-12-07T00:00:00+03:00',
    })
  })

  it('reads a stage or an initiator it does not know as unknown, and a bill with no date as undated', () => {
    const row = mapBillsListRow(parse({ ...raw, status: 'archived', initiativeKind: null, initiativeKindMethod: null, statusText: null, lastEventDate: null }))
    expect(row.status).toBe('unknown')
    expect(row.initiativeKind).toBe('unknown')
    expect(row.lastUpdatedAt).toBeUndefined()
    expect(row).not.toHaveProperty('sourceStatusText')
    expect(row).not.toHaveProperty('initiativeKindMethod')
  })
})

describe('buildBillsListFilter', () => {
  it('writes the stage in the server’s list form, and leaves it out for the counts', () => {
    expect(buildBillsListFilter({ q: 'buget', billLocation: 'mediere', billType: 'cetateni' })).toEqual({
      q: { contains: 'buget' },
      billType: { eq: 'parliamentary' },
      status: { in: ['in_progress'] },
    })
    expect(buildBillsListFilter({ q: 'buget', billLocation: 'respins' }, { withStage: false })).toEqual({ q: { contains: 'buget' } })
  })
})
