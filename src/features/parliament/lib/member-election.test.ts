import { describe, expect, it } from 'vitest'
import { foldSlug } from './text-fold'
import { memberElection } from './member-election'

const of = (memberId: string, constituency: string, chamber: 'camera' | 'senat' = 'camera') =>
  memberElection({ memberId, chamber, judetSlug: constituency ? foldSlug(constituency) : '' })

describe('memberElection', () => {
  it("is the member's county and chamber, in the election that gave the mandate", () => {
    expect(of('2:2024:7', 'CLUJ')).toEqual({ kind: 'county', contestKey: 'ro:parliamentary:2024:2024-12-01:chamber:county:CJ', day: '2024-12-01', county: 'Cluj' })
    expect(of('1:2020:7', 'IAŞI', 'senat')).toMatchObject({ contestKey: 'ro:parliamentary:2020:2020-12-06:senate:county:IS', county: 'Iași' })
    expect(of('1:2012:7', 'BUCUREŞTI', 'senat')).toMatchObject({ kind: 'bucharest', contestKey: 'ro:parliamentary:2012:2012-12-09:senate:county:B' })
    expect(of('2:2024:7', 'DIASPORA')).toMatchObject({ kind: 'diaspora', contestKey: 'ro:parliamentary:2024:2024-12-01:chamber:diaspora' })
  })

  it('knows every constituency as Parliament writes it (dev API, 22 December 2026)', () => {
    const names =
      'ALBA ARAD ARGEŞ BACĂU BIHOR BISTRIŢA-NĂSĂUD BOTOŞANI BRAŞOV BRĂILA BUZĂU CARAŞ-SEVERIN CLUJ CONSTANŢA COVASNA CĂLĂRAŞI DOLJ DÂMBOVIŢA GALAŢI GIURGIU GORJ HARGHITA HUNEDOARA IALOMIŢA IAŞI ILFOV MARAMUREŞ MEHEDINŢI MUREŞ NEAMŢ OLT PRAHOVA SATU-MARE SIBIU SUCEAVA SĂLAJ TELEORMAN TIMIŞ TULCEA VASLUI VRANCEA VÂLCEA'.split(' ')
    const codes = names.map((name) => {
      const found = of('2:2024:7', name)
      return found?.kind === 'county' ? found.contestKey.replace(/^.*:/, '') : `${name}: no county`
    })
    expect(codes.filter((code) => !/^[A-Z]{2}$/.test(code))).toEqual([])
    expect(new Set(codes).size).toBe(41)
  })

  it("sends a deputy with no constituency to the minorities' seats", () => {
    expect(of('2:2024:7', '')).toEqual({ kind: 'minorities', contestKey: 'ro:parliamentary:2024:2024-12-01:chamber:national', day: '2024-12-01' })
  })

  it('falls back to the page of the whole election where the county has none', () => {
    expect(of('2:2016:7', 'CLUJ')).toEqual({ kind: 'election', eventKey: 'ro:parliamentary:2016', year: 2016 })
    expect(of('2:2008:7', '')).toEqual({ kind: 'election', eventKey: 'ro:parliamentary:2008', year: 2008 })
    expect(of('2:2024:7', 'Atlantida')).toEqual({ kind: 'election', eventKey: 'ro:parliamentary:2024', year: 2024 })
    // No senator holds a minority seat: one without a constituency is not guessed.
    expect(of('1:2024:7', '', 'senat')).toMatchObject({ kind: 'election' })
  })

  it('sends the eight members of the partial election of 2014 there, not to the results of 2012', () => {
    expect(of('1:2012:177', 'BUCUREŞTI', 'senat')).toEqual({ kind: 'partial-election', eventKey: 'ro:parliamentary:2014', year: 2014 })
    expect(of('2:2012:417', 'TIMIŞ')).toMatchObject({ kind: 'partial-election' })
    // The last of the list elected in 2012.
    expect(of('1:2012:176', 'ARGEŞ', 'senat')).toMatchObject({ kind: 'county', day: '2012-12-09' })
    expect(of('2:2012:412', 'CLUJ')).toMatchObject({ kind: 'county', day: '2012-12-09' })
  })

  it('is nothing for a mandate key that names no year', () => {
    expect(of('dep-001', 'CLUJ')).toBeUndefined()
  })
})
