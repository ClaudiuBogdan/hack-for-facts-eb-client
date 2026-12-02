import { DEFAULT_QUERY, POPULATIONS, repaired, takesFilter, urlSearchOf, type AnalyticsUrlSearch, type GroupBy, type Measure, type PopulationId } from './analytics-model'
import { bandCeiling } from './home-trends'

/**
 * Where the front door's charts lead: each an analytics address written by
 * the analytics model itself (`urlSearchOf` over a repaired question), for
 * one population and the page's year. A filter the population refuses gets
 * no link (null).
 */

function yearSearch(tip: PopulationId, year: number, dupa: GroupBy, masura: Measure = POPULATIONS[tip].defaultMeasure): AnalyticsUrlSearch {
  return urlSearchOf(repaired({ ...DEFAULT_QUERY, tip, period: { kind: 'year', year }, dupa, masura }))
}

/** The population's money by CPV division. */
export function categoriesSearch(tip: PopulationId, year: number): AnalyticsUrlSearch {
  return yearSearch(tip, year, { axis: 'cpv', level: 'diviziune' }, 'lei')
}

/** The population's buyers, by money. */
export function buyersSearch(tip: PopulationId, year: number): AnalyticsUrlSearch {
  return yearSearch(tip, year, { axis: 'cumparator', level: 'cui' }, 'lei')
}

/** The population's suppliers, by money. */
export function sellersSearch(tip: PopulationId, year: number): AnalyticsUrlSearch {
  return yearSearch(tip, year, { axis: 'furnizor', level: 'cui' }, 'lei')
}

/** The year's contract awards, one by one. */
export function awardsSearch(year: number): AnalyticsUrlSearch {
  return yearSearch('contracte', year, { axis: 'inregistrari' })
}

/** The year's direct purchases, month by month. */
export function directMonthsSearch(year: number): AnalyticsUrlSearch {
  return yearSearch('directe', year, { axis: 'timp', bucket: 'month' })
}

/** The year's direct purchases in one value band, exactly the ones the band counts; null while the population refuses the value filter. */
export function valueBandSearch(band: { readonly min: number; readonly max: number | null }, year: number): AnalyticsUrlSearch | null {
  if (!takesFilter('directe', 'valoare')) return null
  return urlSearchOf(repaired({ ...DEFAULT_QUERY, tip: 'directe', period: { kind: 'year', year }, dupa: { axis: 'inregistrari' }, valoare: { min: band.min, max: bandCeiling(band) } }))
}
