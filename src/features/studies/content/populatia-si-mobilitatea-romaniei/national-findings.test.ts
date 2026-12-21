import { describe, expect, it } from 'vitest'
import { findClaim } from '../../components/use-study'
import { CLAIMS, SOURCES } from './index'
import { BOUNDARY_CENTRES, DIRECTION_YEARS } from './national-findings'

const value = (id: string) => findClaim(CLAIMS, id).value

describe('national findings, December 2026', () => {
  it('reconciles births, deaths and international migration with the next January estimate', () => {
    expect(value('D05.births') - value('D05.deaths')).toBe(value('D05.natural'))
    expect(value('D05.arrivals') - value('D05.departures')).toBe(value('D05.net'))
    expect(value('D05.natural') + value('D05.net')).toBe(value('D05.change'))
    expect(value('D07.2026.total') - value('D07.2025.total')).toBe(value('D05.change'))
  })

  it('preserves the published Eurostat precision, category order and gap', () => {
    expect(['DEG1', 'DEG2', 'DEG3'].map((key) => value(`SILC.${key}`))).toEqual([13.7, 24.3, 39.8])
    expect(value('SILC.DEG3') - value('SILC.DEG1')).toBeCloseTo(26.1)
  })

  it('checks both address change series every year and the omitted directions in 2025', () => {
    expect(DIRECTION_YEARS).toEqual(Array.from({ length: 15 }, (_, i) => 2011 + i))
    for (const year of DIRECTION_YEARS) {
      expect(value(`POP311A.${year}.toRural`)).toBeGreaterThan(value(`POP311A.${year}.toUrban`))
    }
    const rural = value('POP311A.2025.toRural')
    const urban = value('POP311A.2025.toUrban')
    expect(rural - urban).toBe(39_845)
    expect(rural + urban + 97_724 + 74_400).toBe(value('POP311A.total'))
  })

  it('counts everyone in their own census year', () => {
    for (const year of [1966, 2021]) {
      expect(value(`R101.${year}.urban`) + value(`R101.${year}.rural`)).toBe(value(`R101.${year}.total`))
    }
    expect(value('R101.1966.total') - value('R101.2021.total')).toBe(49_348)
    expect(value('R101.2021.rural')).toBe(findClaim(CLAIMS, 'RU.communes.residents').numerator)
  })

  it('uses the full commune denominator for both tests and the subset for development', () => {
    expect(value('D20.total')).toBe(value('RU.communes.units'))
    expect(value('D20.double')).toBe(187)
    expect(value('D20.operating')).toBe(0)
    expect(value('D20.double') - value('D20.development')).toBe(6)
  })

  it('distinguishes gains in share from gains in people in the 100 territories', () => {
    expect(value('D09.both') + value('D09.relative')).toBe(value('D09.share'))
    expect(value('D09.share') + value('D09.decline')).toBe(value('D09.total'))
    expect(value('D09.total')).toBe(100)
  })

  it('keeps the cities in the high school comparison nested and in complete groups of five', () => {
    const towns = ['towns', 'decline', 'receive', 'majority'].map((key) => value(`D16.${key}`))
    expect(towns).toEqual([138, 120, 110, 45])
    for (const n of towns.slice(1)) expect(n % 5).toBe(0)
  })

  it('reconciles the two census populations, including people without a fixed workplace', () => {
    const areas = ['R516.rural', 'R516.urban'].map((id) => findClaim(CLAIMS, id))
    expect(areas.reduce((sum, a) => sum + (a.numerator ?? NaN), 0)).toBe(1_821_291)
    expect(areas.reduce((sum, a) => sum + (a.denominator ?? NaN), 0)).toBe(7_689_171)
  })

  it('uses the same geography and year but separate national totals for homes and employment', () => {
    expect(value('D12.units') + value('D09.total')).toBe(value('GEO.units'))
    expect(findClaim(CLAIMS, 'D12.homes')).toMatchObject({ denominator: 60_978, numerator: 28_759, reference: { ro: '2024' } })
    expect(findClaim(CLAIMS, 'M03.employees.surroundings')).toMatchObject({
      numerator: 926_809,
      denominator: 5_453_155,
      reference: { ro: 'media anului 2024' },
    })
  })

  it('shows every reversal once, with the correct pair of signs', () => {
    expect(new Set(BOUNDARY_CENTRES.map((c) => c.core)).size).toBe(value('D10.reverse'))
    expect(BOUNDARY_CENTRES).toHaveLength(value('D10.reverse'))
    for (const { core } of BOUNDARY_CENTRES) {
      expect(value(`D10.${core}.legal`)).toBeLessThan(0)
      expect(value(`D10.${core}.functional`)).toBeGreaterThan(0)
    }
    expect(value('D10.reverse') + value('D10.rise') + value('D10.fall')).toBe(value('D10.total'))
  })

  it('keeps unclassified communes in the reconstructed population threshold group', () => {
    expect(value('ACCESS.unknown')).toBe(12)
    expect(value('ACCESS.near') + value('ACCESS.far') + value('ACCESS.unknown')).toBe(value('ACCESS.total'))
    expect(value('ACCESS.difference')).toBe(479_789 - 479_290)
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length)
  })
})
