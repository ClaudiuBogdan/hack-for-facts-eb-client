import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COUNTY_SEATS } from './county-seats'

/** The list against the site's own map of localities, which names each county's seat. */
describe('the county seats', () => {
  it('are the localities the map calls so, and București, under their own names and codes', () => {
    const { features } = JSON.parse(readFileSync('public/geojson/uat-2026-10-28.json', 'utf8')) as {
      features: readonly { readonly properties: { readonly natcode: string; readonly name: string; readonly natLevName: string } }[]
    }
    const mapped = features.filter(({ properties }) => properties.natLevName === 'Municipiu resedinta de judet').map(({ properties }) => `${properties.natcode} ${properties.name}`)
    expect(mapped).toHaveLength(40)
    expect(COUNTY_SEATS.map(({ siruta, name }) => `${siruta} ${name}`).sort()).toEqual([...mapped, '179132 București'].sort())
  })

  it('stand in the alphabet\'s order', () => {
    const names = COUNTY_SEATS.map(({ name }) => name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'ro')))
  })
})
