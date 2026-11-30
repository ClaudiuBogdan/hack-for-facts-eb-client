import { describe, expect, it } from 'vitest'
import { familyJoinsOf } from './party-families'

const CHAMBER = ['1992', '1996', '2000', '2004', '2008', '2012', '2016', '2020', '2024']
const pairs = (office: 'parliament' | 'european', years: readonly string[]) => familyJoinsOf(office, years).map((join) => `${join.family}: ${join.from.line} ${join.from.year} → ${join.to.line} ${join.to.year}`)

describe('familyJoinsOf (owner, 30 November 2026: a family across renames and alliances)', () => {
  it('joins the PSD family through its renames and alliances, and stops joining once the form stays the same', () => {
    expect(pairs('parliament', CHAMBER).filter((pair) => pair.startsWith('psd:'))).toEqual([
      'psd: fdsn 1992 → pdsr 1996',
      'psd: pdsr 1996 → pdsr2000 2000',
      'psd: pdsr2000 2000 → psdpur 2004',
      'psd: psdpur 2004 → psdpc 2008',
      'psd: psdpc 2008 → usl 2012',
      'psd: usl 2012 → psd 2016',
    ])
  })

  it('carries every member family through an alliance: DA continues PNL and PD, USL continues PSD and PNL', () => {
    const joins = pairs('parliament', CHAMBER)
    expect(joins).toEqual(expect.arrayContaining(['pnl: pnl 1992 → cdr 1996', 'pnl: pnl 2000 → da 2004', 'pnl: da 2004 → pnl 2008', 'pd: pd 2000 → da 2004', 'pd: da 2004 → pdl 2008']))
    expect(joins).toEqual(expect.arrayContaining(['pnl: pnl 2008 → usl 2012', 'pnl: usl 2012 → pnl 2016', 'pd: ard 2012 → pnl 2016']))
  })

  it('joins only consecutive elections of the series given, and the European forms apart', () => {
    expect(pairs('parliament', ['2020', '2024'])).toEqual([])
    expect(pairs('european', ['2007', '2009', '2014', '2019', '2024'])).toEqual([
      'psd: psd 2007 → psdpc 2009',
      'psd: psdpc 2009 → psdunprpc 2014',
      'psd: psdunprpc 2014 → psd 2019',
      'psd: psd 2019 → psdpnl 2024',
      'pnl: pnl 2019 → psdpnl 2024',
      'pd: pd 2007 → pdl 2009',
      'pd: pdl 2014 → pnl 2019',
      'pld: pld 2007 → pdl 2009',
    ])
  })
})
