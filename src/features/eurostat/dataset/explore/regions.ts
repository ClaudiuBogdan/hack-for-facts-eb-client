import type { Loaded } from '../series'
import labels from './region-names.json'

const names: Readonly<Record<string, string>> = labels

/** Eurostat statistical regions, including historical codes. Never infer a country from an arbitrary member code. */
export function regionName(code: string): string | undefined {
  return typeof names[code] === 'string' ? names[code].replace(/ş/gu, 'ș').replace(/ţ/gu, 'ț') : undefined
}

export function countryOf(region: string): string | undefined {
  return regionName(region) ? region.slice(0, 2) : undefined
}

/** Mixed national/regional tables keep the general geography selector. */
export function isRegional(dataset: Loaded): boolean {
  const geo = dataset.axes.find(({ axis }) => axis === 'geo')
  return (
    /\bNUTS\s*2\b/iu.test(dataset.title) &&
    !!geo?.sample.length &&
    geo.sample.every((code) => countryOf(code) !== undefined)
  )
}

export const TOURISM_COUNTRIES = 'TOUR_OCC_NINAT'
export const TOURISM_REGIONS = 'TGS00111'
