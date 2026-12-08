import type { I18n, MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type {
  ElectionAllocationPhase,
  ElectionContest,
  ElectionFamily,
  ElectionOccurrenceKind,
  ElectionPlace,
  ElectionPlaceType,
  ElectionRound,
} from '@/schemas/elections-catalog'

/**
 * The elections pages' words that two places build: the route's `head` (with
 * the request's translator) and the page (with `useLingui()`'s), so a format
 * string cannot drift between them. The API's closed vocabularies (families,
 * offices, place types, kinds, rounds, phases) translate; place and party
 * names stay as the API spells them.
 */

const SITE = 'Transparenta.eu'

function suffix(i18n: I18n): string {
  return `${i18n._(msg`Alegeri`)} — ${SITE}`
}

export function buildCatalogDocumentTitle(i18n: I18n): string {
  return suffix(i18n)
}

const FAMILY_LABEL: Readonly<Record<ElectionFamily, MessageDescriptor>> = {
  local: msg`Alegeri locale`,
  parliamentary: msg`Alegeri parlamentare`,
  presidential: msg`Alegeri prezidențiale`,
  european: msg`Alegeri europarlamentare`,
  referendum: msg`Referendum`,
}

export function familyLabel(i18n: I18n, family: ElectionFamily): string {
  return i18n._(FAMILY_LABEL[family])
}

/** An event by its family and year, both parts of its key: „Alegeri locale 2024". */
type EventNameFields = {
  readonly family: ElectionFamily
  readonly year: number
  readonly occurrences?: readonly { readonly ballotDate: string; readonly ballotEndDate?: string | null; readonly kind: string }[]
}

export function eventName(i18n: I18n, event: EventNameFields): string {
  const first = event.occurrences?.slice().sort((a, b) => a.ballotDate.localeCompare(b.ballotDate))[0]
  if (first && (event.family === 'referendum' || first.kind === 'partial')) {
    const start = formatIsoDate(i18n.locale, first.ballotDate)
    const period = first.ballotEndDate ? `${start} – ${formatIsoDate(i18n.locale, first.ballotEndDate)}` : start
    return `${familyLabel(i18n, event.family)} · ${period}`
  }
  return `${familyLabel(i18n, event.family)} ${String(event.year)}`
}

/** An event is named by its family and year once read, else by its key. */
export function buildEventDocumentTitle(
  i18n: I18n,
  options: { readonly eventKey: string; readonly event?: EventNameFields | null },
): string {
  const eventKey = options.eventKey
  return `${options.event ? eventName(i18n, options.event) : i18n._(msg`Alegerea ${eventKey}`)} — ${SITE}`
}

/** A contest is named by its place and office: „VICTORIA · Primar — …". */
/**
 * The ballot day a contest's key names (`ro:european:2009:2009-06-07:…` → "7 iunie 2009"), or its year when the key has
 * no day: what tells apart two contests for one office in one place (GSC-001 A6). Null for a key of another shape.
 */
export function contestBallotDate(i18n: I18n, contestKey: string): string | null {
  const [, , year, day] = contestKey.split(':')
  const date = day && /^\d{4}-\d{2}-\d{2}$/u.test(day) ? new Date(`${day}T00:00:00Z`) : null
  if (date && !Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat(i18n.locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
  }
  return year && /^\d{4}$/u.test(year) ? year : null
}

/**
 * The contest's place as its title and heading name it: a locality with its county ("VICTORIA (Brăila)"), as the
 * election place pages do, since two localities can share a name (review of GSC-001 A6).
 */
export function contestPlaceLabel(i18n: I18n, contest: ElectionContest): string {
  const place = contestPlaceName(i18n, contest)
  const county = contest.jurisdiction.placeType === 'uat' ? contest.jurisdiction.countyName?.trim() : null
  return county && county !== place ? `${place} (${county})` : place
}

/** The contest page's heading: a referendum's question, else the place and the ballot day. */
export function contestHeading(i18n: I18n, contest: ElectionContest): string {
  if (contest.ballotQuestion) return contest.ballotQuestion
  const date = contestBallotDate(i18n, contest.contestKey)
  const place = contestPlaceLabel(i18n, contest)
  return date ? `${place} · ${date}` : place
}

export function buildContestDocumentTitle(
  i18n: I18n,
  options: { readonly contestKey: string; readonly place?: string | null; readonly office?: string | null },
): string {
  const contestKey = options.contestKey
  const named = options.place && options.office ? `${options.place} · ${options.office}` : options.place || options.office
  const date = named ? contestBallotDate(i18n, contestKey) : null
  return `${named ? (date ? `${named} · ${date}` : named) : i18n._(msg`Scrutinul ${contestKey}`)} — ${suffix(i18n)}`
}

/** The offices the API serves today; any other office shows as the API's own code. */
const OFFICE_LABEL: ReadonlyMap<string, MessageDescriptor> = new Map([
  ['mayor', msg`Primar`],
  ['local_council', msg`Consiliu local`],
  ['county_council', msg`Consiliu județean`],
  ['county_council_president', msg`Președinte de consiliu județean`],
  ['general_mayor', msg`Primar general`],
  ['general_council', msg`Consiliul General al Municipiului București`],
  ['chamber', msg`Camera Deputaților`],
  ['senate', msg`Senat`],
  ['president', msg`Președinte`],
  ['european_parliament', msg`Parlamentul European`],
])

export const isReferendumBallot = (office: string): boolean => /^referendum:q[1-9]\d*$/u.test(office)

export function officeLabel(i18n: I18n, office: string): string {
  const question = /^referendum:q([1-9]\d*)$/u.exec(office)?.[1]
  if (question) return i18n._(msg`Întrebarea ${question}`)
  const label = OFFICE_LABEL.get(office)
  return label ? i18n._(label) : office
}

const PLACE_TYPE_LABEL: Readonly<Record<ElectionPlaceType, MessageDescriptor>> = {
  uat: msg`Localitate`,
  county: msg`Județ`,
  national: msg`Național`,
  diaspora: msg`Diaspora`,
}

export function placeTypeLabel(i18n: I18n, placeType: ElectionPlaceType): string {
  return i18n._(PLACE_TYPE_LABEL[placeType])
}

/** A place by its name as the API spells it; the country and the diaspora have none, and an unknown code shows its key. */
export function contestPlaceName(i18n: I18n, contest: ElectionContest): string {
  const minority = contest.office === 'chamber' && contest.jurisdiction.placeType === 'national' &&
    ['ro:parliamentary:2012', 'ro:parliamentary:2016', 'ro:parliamentary:2020', 'ro:parliamentary:2024'].includes(contest.eventKey)
  return minority ? i18n._(msg`Mandate ale minorităților alocate la nivel național`) : placeName(i18n, contest.jurisdiction)
}

export function placeName(i18n: I18n, place: Pick<ElectionPlace, 'name' | 'placeType' | 'placeKey'>): string {
  if (place.name !== null) return place.name
  if (place.placeType === 'national') return i18n._(msg`România`)
  if (place.placeType === 'diaspora') return i18n._(msg`Diaspora`)
  return place.placeKey
}

const KIND_LABEL: Readonly<Record<ElectionOccurrenceKind, MessageDescriptor>> = {
  general: msg`vot general`,
  runoff: msg`balotaj`,
  mixed: msg`balotaje și voturi repetate`,
  repeat: msg`vot repetat`,
  partial: msg`vot parțial`,
}

export function ballotDayKindLabel(i18n: I18n, kind: ElectionOccurrenceKind): string {
  return i18n._(KIND_LABEL[kind])
}

export function roundLabel(i18n: I18n, round: ElectionRound): string {
  return round === 'unknown' ? i18n._(msg`necunoscut`) : round.slice(1)
}

const PHASE_LABEL: Readonly<Record<Exclude<ElectionAllocationPhase, 'none'>, MessageDescriptor>> = {
  man_1: msg`prima repartizare`,
  man_2: msg`a doua repartizare`,
  final: msg`repartizarea finală`,
}

export function allocationPhaseLabel(i18n: I18n, phase: ElectionAllocationPhase): string {
  return phase === 'none' ? '' : i18n._(PHASE_LABEL[phase])
}

/** An ISO date in the reader's language, read as the calendar day it names; anything else as it came. */
export function formatIsoDate(locale: string, value: string): string {
  const day = /^\d{4}-\d{2}-\d{2}/u.exec(value)?.[0]
  if (day === undefined) return value
  const date = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date)
}

/** A count the API serves as a decimal string, exact at any size. */
export function formatCount(locale: string, value: string): string {
  return new Intl.NumberFormat(locale).format(BigInt(value))
}

/** A share the API rounded to two decimals, shown with both. */
export function formatPercent(locale: string, percent: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(percent) / 100)
}

/** Percentage points, with the API's two decimals. */
export function formatPoints(locale: string, points: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(points))
}
