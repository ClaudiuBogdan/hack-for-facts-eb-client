import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { countyOutsideBucharest, nameWithCounty } from './name-with-county'

describe('nameWithCounty', () => {
  it.each([
    ['Comuna Izvoarele', 'Giurgiu', 'Comuna Izvoarele (Giurgiu)'],
    ['Comuna Albac', 'Alba', 'Comuna Albac (Alba)'],
    ['Consiliul Local Timisoara', 'Timiș', 'Consiliul Local Timisoara (Timiș)'],
    ['Comuna Satu Mare', 'Harghita', 'Comuna Satu Mare (Harghita)'],
    ['Sectorul 1', 'București', 'Sectorul 1 (București)'],
  ])('%s of %s is %s', (name, county, named) => {
    expect(nameWithCounty(name, county)).toBe(named)
  })

  it.each([
    ['Municipiul Cluj-Napoca', 'Cluj'],
    ['Comuna Dărăști-Ilfov', 'ILFOV'],
    ['Judetul Caras-Severin', 'Caraș-Severin'],
    ['Consiliul Judetean Hunedoara', 'Hunedoara'],
    ['Scoala Gimnaziala "Exemplu", Arad', 'Arad'],
    ['Municipiul Bucuresti', 'Municipiul București'],
    ['Municipiul Bucuresti', 'București'],
  ])('%s of %s stays as it is', (name, county) => {
    expect(nameWithCounty(name, county)).toBe(name)
  })

  it.each([null, undefined, '', ' '])('a county that is not known (%j) adds nothing', (county) => {
    expect(nameWithCounty('Comuna Izvoarele', county)).toBe('Comuna Izvoarele')
  })

  it('an institution’s title leaves Bucharest out, however it is written, and no other county', () => {
    for (const county of ['Municipiul București', 'BUCURESTI', null, undefined, '']) expect(countyOutsideBucharest(county), String(county)).toBeNull()
    for (const county of ['Alba', 'Caraș-Severin', 'Ilfov']) expect(countyOutsideBucharest(county)).toBe(county)
  })

  it('gives every town hall in the country a name of its own', () => {
    const { features } = JSON.parse(readFileSync('public/geojson/uat-2026-10-28.json', 'utf8')) as {
      readonly features: readonly { readonly properties: { readonly name: string; readonly natLevName: string; readonly county: string } }[]
    }
    const places = features.map(({ properties: { name, natLevName, county } }) => ({ name: `${natLevName} ${name}`, county }))
    expect(places.length).toBeGreaterThan(3000)
    expect(new Set(places.map(({ name }) => name)).size).toBeLessThan(places.length)
    expect(new Set(places.map(({ name, county }) => nameWithCounty(name, county))).size).toBe(places.length)
  })
})
