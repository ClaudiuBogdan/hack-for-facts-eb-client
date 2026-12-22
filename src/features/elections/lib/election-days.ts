import type { ElectionEvent, ElectionOccurrence, ElectionContestsSearch } from '@/schemas/elections-catalog'

/** An event's ballot days, earliest first. */
export function ballotDaysOf(event: ElectionEvent): readonly ElectionOccurrence[] {
  return [...event.occurrences].sort((left, right) => left.ballotDate.localeCompare(right.ballotDate))
}

/**
 * The ballot day an address names by its date (a day's identity within its
 * event); an address that names none gets the event's first day. `null`: the
 * event has no day on that date, or no day at all.
 */
export function selectBallotDay(event: ElectionEvent, date: string | undefined): ElectionOccurrence | null {
  if (date !== undefined) return event.occurrences.find((day) => day.ballotDate === date) ?? null
  return ballotDaysOf(event)[0] ?? null
}

/** These offices publish national totals separately from their contests on a general ballot. */
export function nationalOffices(event: ElectionEvent, day: ElectionOccurrence | null) {
  if (!day) return []
  const offices = event.family === 'parliamentary' ? ['chamber', 'senate']
    : event.family === 'local' ? ['mayor', 'local_council', 'county_council', 'county_council_president'] : []
  return offices.filter(office => day.offices.some(entry => entry.office === office && (entry.firstCountyTotal || (entry.hasNationalTotals ?? day.kind === 'general'))))
}

export const hasCountyOfficeTotals = (office: string, day?: ElectionOccurrence) =>
  !!day?.offices.find(item => item.office === office)?.firstCountyTotal || office === 'mayor' || office === 'local_council'

export function officeTotalTarget(event: ElectionEvent, day: ElectionOccurrence | null, search: ElectionContestsSearch) {
  const office = search.total
  if (!day || !office || !nationalOffices(event, day).includes(office)) return null
  if (search.zona && !hasCountyOfficeTotals(office, day)) return null
  const entry = day.offices.find(item => item.office === office)
  const first = entry?.hasNationalTotals === false ? entry.firstCountyTotal : null
  const placeKey = search.zona ? 'county:' + search.zona : (first ?? 'national')
  return { occurrenceKey: day.occurrenceKey, office, contestKey: null, jurisdiction: { placeKey }, activatedAt: event.publication.activatedAt }
}

/** The two places on an election's page its older addresses point at. */
export const RESULTS_ID = 'rezultate-nationale'
export const CONTESTS_ID = 'scrutine'

/** Whether the address asks for the list of contests itself (a filter, a later page, a day the election has not): `?data=` alone only sets its day. */
export function asksForContests(event: ElectionEvent, search: ElectionContestsSearch): boolean {
  return search.functie !== undefined || search.arie !== undefined || search.judet !== undefined || search.pagina !== undefined || selectBallotDay(event, search.data) === null
}

/** The days with contests, latest first: a runoff says who the race ended with, a first round does not. */
export const contestDaysOf = (event: ElectionEvent): readonly ElectionOccurrence[] =>
  [...ballotDaysOf(event)].reverse().filter((day) => day.offices.some((entry) => entry.contests > 0))

/** One county of the source's test, as in Parliament before 2012 and in 2016, is no map and no choice. */
const FEW_CONTESTS = 2

/**
 * The offices with totals by county that the map (`drawn`) leaves out: an office the address names, and any with
 * contests across the country.
 */
export const countyOnlyOffices = (event: ElectionEvent, day: ElectionOccurrence | null, drawn: readonly string[], asked: string | undefined): readonly string[] =>
  day === null
    ? []
    : nationalOffices(event, day).filter(
        (office) => !drawn.includes(office) && hasCountyOfficeTotals(office, day) && (office === asked || (day.kind === 'general' && (day.offices.find((entry) => entry.office === office)?.contests ?? 0) > FEW_CONTESTS)),
      )
