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

/** Parliament before 2012 and in 2016 has the totals of one county, Alba: a trial, not a choice to offer. */
const FEW_CONTESTS = 2

/**
 * The offices with totals by county that the map (`drawn`) leaves out: offered where the counties are many, or where the
 * address already names a county.
 */
export const countyOnlyOffices = (event: ElectionEvent, day: ElectionOccurrence | null, drawn: readonly string[], { zona: county, total }: Pick<ElectionContestsSearch, 'zona' | 'total'>): readonly string[] => {
  if (day === null) return []
  const isFew = day.kind === 'partial' || day.kind === 'repeat'
  return day.offices
    .filter((entry) => entry.firstCountyTotal && !drawn.includes(entry.office) && nationalOffices(event, day).includes(entry.office))
    // By-elections answer an address that names both, and are not offered.
    .filter((entry) => (isFew ? county !== undefined && total === entry.office : event.family === 'local' || entry.contests > FEW_CONTESTS || county !== undefined))
    .map((entry) => entry.office)
}
