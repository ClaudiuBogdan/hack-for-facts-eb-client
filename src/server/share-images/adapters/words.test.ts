import { describe, expect, it } from 'vitest'
import { columnsOf } from './words'

const row = (...values: readonly (number | null)[]) => columnsOf(values.map((value, index) => ({ label: String(2021 + index), value })), 'ro', 'RON').map(({ amount }) => amount.replace(/\u00a0/gu, ' '))

describe('the amounts of one row of columns', () => {
  it('stand all in the unit of the largest, with its decimals', () => {
    expect(row(1_075_540_248, 984_305_251, 1_890_599_538, 3_851_839_714, 902_295_040)).toEqual(['1,08 mld. lei', '0,98 mld.', '1,89 mld.', '3,85 mld.', '0,90 mld.'])
    expect(row(7_467_352_321, 9_883_474_314, 12_256_333_315)).toEqual(['7,5 mld. lei', '9,9 mld.', '12,3 mld.'])
    expect(row(570_100_000, 634_000_000, 916_050_000)).toEqual(['570 mil. lei', '634 mil.', '916 mil.'])
    // Rounded first: 999.6 million is one billion.
    expect(row(500_000_000, 999_600_000)).toEqual(['0,50 mld. lei', '1,00 mld.'])
  })

  it('a row that reaches a million by rounding is written in millions', () => {
    expect(row(999_999.5, 999_999.5)).toEqual(['1,00 mil. lei', '1,00 mil.'])
    expect(row(400_000, 999_999.4)).toEqual(['400.000 lei', '999.999'])
  })

  it('one that would read zero takes a digit more, by itself', () => {
    expect(row(3_850_000_000, 4_000_000)).toEqual(['3,85 mld. lei', '0,004 mld.'])
    expect(row(832_000_000, 400_000)).toEqual(['832 mil. lei', '0,4 mil.'])
  })

  it('the whole row takes the next smaller unit where that still says nothing', () => {
    expect(row(3_850_000_000, 400_000)).toEqual(['3.850 mil. lei', '0,4 mil.'])
    expect(row(8_380_000, 300)).toEqual(['8.380.000 lei', '300'])
    // And there as many digits as it needs: it is never written as zero.
    expect(row(3_850_000_000, 4_000)).toEqual(['3.850 mil. lei', '0,004 mil.'])
  })

  it('a real zero is a zero, a year without data none, and small amounts stand in full', () => {
    expect(row(1_843_299, null, 0, 218_720, 0)).toEqual(['1,84 mil. lei', 'fără date', '0', '0,22 mil.', '0'])
    expect(row(82_955, 172_878, 0)).toEqual(['82.955 lei', '172.878', '0'])
  })
})
