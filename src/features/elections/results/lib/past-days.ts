import { MAYOR_YEARS, mayorOccurrence } from '../../lib/mayor-ballots'

/**
 * The days an office was on the ballot in one place, for „Aici, la celelalte alegeri": one entry an edition, newest
 * first. A mayor's race is shown on its deciding day, the runoff or the repeat where the place had one. No list of
 * 2004's 1,842 runoffs exists here, so its four days are given latest first and the first one served is the answer.
 */

const LOCAL = ['ro:local:2024:2024-06-09', 'ro:local:2020:2020-09-27', 'ro:local:2016:2016-06-05', 'ro:local:2012:2012-06-10', 'ro:local:2004:2004-06-06'] as const
const PARLIAMENT = ['ro:parliamentary:2024:2024-12-01', 'ro:parliamentary:2020:2020-12-06', 'ro:parliamentary:2012:2012-12-09'] as const
const MAYORS_2004 = ['2004-06-27', '2004-06-20', '2004-06-13', '2004-06-06'].map((date) => `ro:local:2004:${date}`)

const DAYS: Readonly<Record<string, readonly string[]>> = {
  local_council: LOCAL,
  county_council: LOCAL,
  // Elected apart from the council only in these three elections.
  county_council_president: LOCAL.filter((day) => /:(?:2024|2020|2012):/u.test(day)),
  // Contests by county: the other elections are served for the whole country.
  chamber: PARLIAMENT,
  senate: PARLIAMENT,
}

/** The election's year, from the key: a repeat of 2020 was held in January 2021. */
export const yearOfDay = (occurrenceKey: string): string => occurrenceKey.split(':')[2] ?? ''

export function pastDays(office: string, siruta: string | null): readonly (readonly string[])[] {
  if (office === 'mayor') return siruta === null ? [] : [...MAYOR_YEARS.map((year) => [mayorOccurrence(year, siruta)]), MAYORS_2004]
  return (DAYS[office] ?? []).map((day) => [day])
}

/**
 * An edition's answer, from its days' answers given latest first: the latest day that has anything to say. A day whose
 * read failed or is still under way hides the days before it, since an earlier round shown in its place would name
 * the wrong one first.
 */
export function decidingAnswer<Answer extends { readonly state: string }>(answers: readonly Answer[]): Answer | { readonly state: 'none' } {
  return answers.find((answer) => answer.state !== 'none') ?? { state: 'none' }
}
