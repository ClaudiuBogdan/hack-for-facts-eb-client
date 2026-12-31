import { describe, expect, it } from 'vitest'
import places from '@/features/studies/content/populatia-si-mobilitatea-romaniei/edition/places.json'
import countyPopulations from './ins-county-population.json'

/** Source of both lists: INS, 2021 census, definitive results. */
const COUNTRY_POPULATION = 19_053_815

describe('county populations', () => {
  const counties = Object.fromEntries(Object.entries(countyPopulations).filter(([name]) => name !== 'Național'))

  it('equal the census population of their localities', () => {
    const census: Record<string, number> = {}
    for (const { county, p21 } of places) census[county] = (census[county] ?? 0) + p21

    expect(counties).toEqual(census)
  })

  it('sum to the country total of the census', () => {
    expect(Object.keys(counties)).toHaveLength(42)
    expect(Object.values(counties).reduce((sum, population) => sum + population, 0)).toBe(COUNTRY_POPULATION)
  })
})
