#!/usr/bin/env node
/**
 * Writes the shapes the share cards draw a place from, `public/assets/share/places.json`: every locality and county of
 * the maps' own boundaries, projected as the site's maps are (longitudes shortened by the cosine of the middle latitude)
 * and packed as steps on a whole-number grid. 2.2 MB of GeoJSON become 0.4 MB, which the drawing process reads once.
 *
 *   yarn share:places
 *
 * Run it when the boundaries change (a new dated GeoJSON under `public/geojson/`) and name the new files here.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { CAPITAL, type PlacesFile } from '../src/server/share-images/templates/kit/places'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LOCALITIES = 'public/geojson/uat-2026-10-28.json'
const COUNTIES = 'public/geojson/judete-2026-10-28.json'
const OUT = resolve(ROOT, 'public/assets/share/places.json')
/** The width of the country on the grid: a step is about 90 m. */
const WIDTH = 8000

type Properties = { readonly natcode?: string; readonly mnemonic?: string; readonly countyMn?: string }
const read = (path: string) => (JSON.parse(readFileSync(resolve(ROOT, path), 'utf8')) as FeatureCollection<Polygon | MultiPolygon, Properties>).features
const ringsOf = ({ geometry }: Feature<Polygon | MultiPolygon>) => (geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat())

const localities = read(LOCALITIES)
const counties = read(COUNTIES)
const points = counties.flatMap(ringsOf).flat()
const [west, east] = [Math.min(...points.map(([lon]) => lon!)), Math.max(...points.map(([lon]) => lon!))]
const [south, north] = [Math.min(...points.map(([, lat]) => lat!)), Math.max(...points.map(([, lat]) => lat!))]
const shorter = Math.cos((((south + north) / 2) * Math.PI) / 180)
const scale = WIDTH / ((east - west) * shorter)

/** One ring as its first point and the steps to the others, without its repeated last point. */
function pack(ring: number[][]): number[] {
  const steps: number[] = []
  let at: readonly [number, number] = [0, 0]
  for (const [lon, lat] of ring.slice(0, -1)) {
    const next = [Math.round((lon! - west) * shorter * scale), Math.round((north - lat!) * scale)] as const
    if (steps.length > 0 && next[0] === at[0] && next[1] === at[1]) continue
    steps.push(next[0] - at[0], next[1] - at[1])
    at = next
  }
  return steps
}
/** A ring of fewer than three points on the grid is a sliver nobody sees. */
const shape = (feature: Feature<Polygon | MultiPolygon>) => ringsOf(feature).map(pack).filter((ring) => ring.length >= 6)

const file: PlacesFile = {
  source: [LOCALITIES, COUNTIES],
  localities: {
    ...Object.fromEntries(localities.map((feature) => [feature.properties.natcode!, shape(feature)])),
    [CAPITAL]: localities.filter((feature) => feature.properties.countyMn === 'B').flatMap(shape),
  },
  counties: Object.fromEntries(counties.map((feature) => [feature.properties.mnemonic!, shape(feature)])),
}
mkdirSync(dirname(OUT), { recursive: true })
const text = JSON.stringify(file)
writeFileSync(OUT, `${text}\n`)
console.log(`${Object.keys(file.localities).length} localities, ${Object.keys(file.counties).length} counties, ${(text.length / 1000).toFixed(0)} kB`)
