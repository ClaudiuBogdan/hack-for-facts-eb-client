import { describe, expect, it } from 'vitest'
import { groupByNotice, tidyPurchaseTitle, type NoticeRow } from './notice-groups'

const row = (over: Partial<NoticeRow>): NoticeRow =>
  ({
    recordId: 'r',
    noticeNo: 'CAN1',
    title: 'Lucrări',
    cpvCode: '45000000-7',
    awardDay: '2025-05-02',
    amountLei: 10,
    ceiling: false,
    underReview: false,
    winnerCount: 1,
    winners: [],
    buyer: null,
    ...over,
  }) as NoticeRow

describe('awards by their notice', () => {
  it('puts one notice’s contracts together, in the list’s order, with the sum of the ones that count', () => {
    const groups = groupByNotice(
      [
        row({ recordId: 'a' }),
        row({ recordId: 'b', noticeNo: 'CAN2', title: null }),
        row({ recordId: 'c', amountLei: 5, awardDay: '2025-04-01' }),
        row({ recordId: 'd', amountLei: 900, underReview: true }),
      ],
      'institution',
    )
    expect(groups.map((group) => group.rows.map((own) => own.recordId))).toEqual([['a', 'c', 'd'], ['b']])
    expect(groups[0]).toMatchObject({ counted: 2, countedLei: 15, firstDay: '2025-04-01', lastDay: '2025-05-02' })
  })

  it('never adds a framework’s ceiling, and keeps a record without a notice on its own', () => {
    const groups = groupByNotice(
      [
        row({ recordId: 'a', ceiling: true, amountLei: 100 }),
        row({ recordId: 'b', ceiling: true, amountLei: 300 }),
        row({ recordId: 'c', noticeNo: null }),
        row({ recordId: 'd', noticeNo: null }),
      ],
      'institution',
    )
    expect(groups).toHaveLength(3)
    expect(groups[0]).toMatchObject({ counted: 0, countedLei: 0, frameworks: 2, ceilings: { from: 100, to: 300 } })
  })

  it('leaves a joint win out of a firm’s sum, and in an institution’s', () => {
    const rows = [row({ recordId: 'a' }), row({ recordId: 'b', amountLei: 70, winnerCount: 3 })]
    expect(groupByNotice(rows, 'firm')[0]!.countedLei).toBe(10)
    expect(groupByNotice(rows, 'institution')[0]!.countedLei).toBe(80)
  })

  it('names a purchase by its category’s words, without the code', () => {
    expect(tidyPurchaseTitle('79400000-8 - Consultanta in afaceri (Rev.2)')).toBe('Consultanta in afaceri')
    expect(tidyPurchaseTitle('Reparații acoperiș')).toBe('Reparații acoperiș')
    expect(tidyPurchaseTitle('79400000-8 - ')).toBe('79400000-8 - ')
  })
})
