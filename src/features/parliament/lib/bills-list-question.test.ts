import { describe, expect, it } from 'vitest'
import { billsAddressPatch, billsReadSearch, nextPageStep, readBillsQuestion } from './bills-list-question'

describe('readBillsQuestion', () => {
  it('reads the default view: every bill, latest first, a first page of 25', () => {
    expect(readBillsQuestion({})).toEqual({ q: undefined, stage: undefined, initiator: undefined, from: undefined, to: undefined, sort: 'updated_desc', page: 1, pageSize: 25 })
  })

  it('reads the four old "in procedure" values as one stage, and the old initiator values as the two the API has', () => {
    for (const billLocation of ['camera', 'senat', 'mediere', 'presedinte'] as const) expect(readBillsQuestion({ billLocation }).stage).toBe('lucru')
    expect(readBillsQuestion({ billLocation: 'clasat' }).stage).toBe('clasat')
    expect(readBillsQuestion({ billType: 'ordonanta' }).initiator).toBe('guvern')
    expect(readBillsQuestion({ billType: 'cetateni' }).initiator).toBe('parlamentar')
  })

  it('reads an old ?page=N with no size as pages of 10, so it opens the rows it opened before', () => {
    expect(readBillsQuestion({ page: 3 })).toMatchObject({ page: 3, pageSize: 10 })
    expect(readBillsQuestion({ page: 3, pageSize: 10 })).toMatchObject({ page: 3, pageSize: 10 })
    expect(readBillsQuestion({ page: 3, pageSize: 100 })).toMatchObject({ page: 3, pageSize: 100 })
  })
})

describe('billsReadSearch', () => {
  it('sends today’s keys only for what is set; "În lucru" is read by the API as in progress', () => {
    const question = readBillsQuestion({ q: ' buget ', billLocation: 'senat', billType: 'guvern', sortBy: 'title_asc' })
    expect(billsReadSearch(question)).toEqual({ q: 'buget', billLocation: 'camera', billType: 'guvern', sortBy: 'title_asc', page: 1, pageSize: 25 })
    expect(billsReadSearch(readBillsQuestion({ page: 4, pageSize: 100 }), 1)).toEqual({ page: 1, pageSize: 100 })
  })
})

describe('billsAddressPatch', () => {
  it('writes nothing for the default view, so page one stays indexable', () => {
    expect(Object.values(billsAddressPatch(readBillsQuestion({ q: 'x' }), { q: undefined })).every((value) => value === undefined)).toBe(true)
  })

  it('returns to the first page at its first length on any change but a page move', () => {
    const question = readBillsQuestion({ page: 3, pageSize: 100, billType: 'guvern' })
    expect(billsAddressPatch(question, { stage: 'respins' })).toMatchObject({ billLocation: 'respins', billType: 'guvern', page: undefined, pageSize: undefined })
  })

  it('always names the size of a later page, so it is never read as an old one', () => {
    expect(billsAddressPatch(readBillsQuestion({ pageSize: 25 }), { page: 2, pageSize: 25 })).toMatchObject({ page: 2, pageSize: 25 })
    expect(billsAddressPatch(readBillsQuestion({}), { page: 1, pageSize: 50 })).toMatchObject({ page: undefined, pageSize: 50 })
  })

  it('drops the default order', () => {
    expect(billsAddressPatch(readBillsQuestion({ sortBy: 'title_asc' }), { sort: 'updated_desc' }).sortBy).toBeUndefined()
  })
})

describe('nextPageStep', () => {
  it('grows 10 → 25 → 50 → 100, then stops', () => {
    expect([10, 25, 50, 100].map(nextPageStep)).toEqual([25, 50, 100, undefined])
  })
})
