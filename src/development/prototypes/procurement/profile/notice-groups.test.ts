import { describe, expect, it } from 'vitest'
import type { AwardRow } from '../shared/award-rows'
import { groupByNotice, tidyPurchaseTitle } from './notice-groups'

const row = (id: string, over: Partial<AwardRow> = {}): AwardRow => ({ id, day: '2025-12-23', amount: 10, kind: 'ordinary', title: 'Reactivi', cpvCode: '33696500-0', noticeNo: 'N1', winners: [], buyer: null, counted: true, ...over })

describe('awards by notice', () => {
  it('keeps the list’s order and gathers a notice’s records once', () => {
    const groups = groupByNotice([row('a'), row('b', { noticeNo: 'N2' }), row('c', { day: '2025-12-30', amount: 5 })], 'institution')
    expect(groups.map((group) => group.rows.map((entry) => entry.id))).toEqual([['a', 'c'], ['b']])
    expect(groups[0]).toMatchObject({ counted: 2, countedLei: 15, firstDay: '2025-12-23', lastDay: '2025-12-30' })
  })

  it('never adds a framework’s ceiling, and says the ceilings as a range', () => {
    const framework = { kind: 'framework_agreement', counted: false }
    expect(groupByNotice([row('a', { ...framework, amount: 200 }), row('b', { ...framework, amount: 50 }), row('c')], 'institution')[0]).toMatchObject({ counted: 1, countedLei: 10, frameworks: 2, ceilings: { from: 50, to: 200 } })
  })

  it('leaves a joint win out of a firm’s own sum, not out of its institution’s', () => {
    const winner = { order: 1, shown: { kind: 'company' as const, name: 'Firma Exemplu SRL', code: '1234567' }, disclosed: true }
    const rows = [row('alone', { winners: [winner] }), row('joint', { amount: 90, winners: [winner, { ...winner, order: 2 }] })]
    expect(groupByNotice(rows, 'firm')[0]).toMatchObject({ counted: 1, countedLei: 10 })
    expect(groupByNotice(rows, 'institution')[0]).toMatchObject({ counted: 2, countedLei: 100 })
  })

  it('leaves records with no notice number apart', () => {
    expect(groupByNotice([row('a', { noticeNo: null }), row('b', { noticeNo: null })], 'institution')).toHaveLength(2)
  })
})

it('says a purchase by its category’s words', () => {
  expect(tidyPurchaseTitle('79400000-8 - Consultanta in afaceri si in management (Rev.2)')).toBe('Consultanta in afaceri si in management')
  expect(tidyPurchaseTitle('Reparatii acoperis')).toBe('Reparatii acoperis')
  expect(tidyPurchaseTitle('24000000-4 - ')).toBe('24000000-4 - ')
})
