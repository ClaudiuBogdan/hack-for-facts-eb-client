import type { I18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import type { ElectionContest, ElectionPlace } from '@/schemas/elections-catalog'
import { placeName } from '../../analytics/lib/display-name'
import { contestBallotDate, contestPlaceName, placeTypeLabel } from '../../catalog/elections-catalog-text'
import { countyNameRo } from '@/lib/territory-counties'

/** How a contest's place and day are written for a reader. */

const CAPITAL = 'B'
/** Two localities can share a name; two municipalities do not. */
const isMunicipality = (name: string) => /^municipiul\b/iu.test(name)

/** „în județul Iași" for a locality; București's sectors have a city, not a county. */
export function countyOf(place: ElectionPlace): string | null {
  if (place.placeType !== 'uat') return null
  if (place.countyCode === CAPITAL) return placeName(place.name ?? '').includes('București') ? null : t`București`
  return place.countyName ? t`județul ${placeName(place.countyName)}` : null
}

function countyTitle(code: string | null, name: string | null): string {
  if (code === CAPITAL) return t`Municipiul București`
  return t`Județul ${name ? placeName(name) : (code && countyNameRo(code)) || code || ''}`
}

/** A place as a heading names it: a locality that could have a namesake carries its county. */
export function placeTitle(i18n: I18n, contest: ElectionContest, place: ElectionPlace = contest.jurisdiction): string {
  if (place.placeType === 'national') return contestPlaceName(i18n, contest)
  if (place.placeType === 'diaspora') return placeTypeLabel(i18n, 'diaspora')
  return placeTitleOf(place)
}

/** A place on its own, outside a contest: „Comuna Exemplu (Mureș)". */
export function placeTitleOf(place: ElectionPlace): string {
  if (place.placeType === 'county') return countyTitle(place.countyCode, place.countyName ?? place.name)
  const name = placeName(place.name ?? place.placeKey)
  return isMunicipality(name) || !place.countyName || place.countyCode === CAPITAL ? name : `${name} (${placeName(place.countyName)})`
}

/** A chosen place before its result is read, where the address alone names it. */
export function placeTitleOfKey(i18n: I18n, placeKey: string): string | null {
  if (placeKey === 'diaspora') return placeTypeLabel(i18n, 'diaspora')
  return placeKey.startsWith('county:') ? countyTitle(placeKey.slice(7), null) : null
}

/**
 * The day in a heading: the year for a general vote, the date for any other day, and for one whose kind cannot be known.
 * While the kind is still being read most votes are general, so the year stands (the date is in the line under it).
 * Two days of one race in one year are two headings (GSC-001 A6).
 */
export function dayTitle(i18n: I18n, contestKey: string, kind: string | null | undefined, pending = false): { readonly text: string; readonly isDate: boolean } {
  const year = contestKey.split(':')[2] ?? contestKey
  const date = kind === 'general' || (kind == null && pending) ? null : contestBallotDate(i18n, contestKey)
  return date === null ? { text: year, isDate: false } : { text: date, isDate: true }
}
