import type { YearColumn } from '../components/profile/profile-time-charts'
import type { BuyerProfile } from './buyer-model'
import { DIRECT_COMPARABLE_FROM } from './home-model'
import { periodYear } from './profile-period'

/**
 * The institution's years as its years chart draws them (`YearsChart`): the
 * institution page's „Pe ani" and the entity page's procurement view.
 */

/** The years from the page's first through the year in progress (or the year shown, should it be later). */
export function institutionColumnsOf(profile: BuyerProfile): readonly YearColumn[] {
  const last = Math.max(profile.partYear ?? profile.latest, periodYear(profile.period) ?? 0)
  const direct = new Map(profile.directYears.map((point) => [point.year, point]))
  const awards = new Map(profile.awardYears.map((point) => [point.year, point]))
  const firms = new Map((profile.firmsByYear ?? []).map((point) => [point.year, point.count]))
  // The awards' years are unknown, not none, when the API served no award figures at all.
  const awardsRead = profile.awards.count !== null || profile.awardYears.length > 0
  return Array.from({ length: Math.max(0, last - profile.firstYear + 1) }, (_, index) => {
    const year = profile.firstYear + index
    const published = year >= DIRECT_COMPARABLE_FROM
    return {
      year,
      value: published ? (direct.get(year)?.value ?? null) : null,
      count: published ? (direct.get(year)?.count ?? null) : null,
      contracts: awardsRead ? (awards.get(year)?.count ?? 0) : null,
      parties: firms.get(year) ?? null,
      part: year > profile.latest,
      published,
    }
  })
}
