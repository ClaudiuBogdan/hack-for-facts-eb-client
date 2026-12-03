import { t } from '@lingui/core/macro'

/**
 * The national ballot days the Prezență view draws, 1990–2025 (owner, 29 November 2026: history in the analysis
 * views; checked against the dev API that day). Each day says where its figures live: the office's national result
 * (inside the national contest for the president and the European Parliament), the votes abroad (a diaspora scope
 * of that contest, or the Chamber's diaspora contest where one exists), and whether its counties are served in one
 * read. The keys of the days drawn before the history (c2020, eu2024, lc2024, p2024, c2024, p2025a, p2025b) are kept.
 */

export type TurnoutFamily = 'presidential' | 'european' | 'parliamentary' | 'local'

export type TurnoutDaySpec = {
  readonly key: string
  readonly occurrence: string
  readonly office: string
  /** Whether the national figures live inside the office's national contest (the president, the European Parliament). */
  readonly contest: boolean
  readonly family: TurnoutFamily
  /** The presidential round; `null` for a one-round day. */
  readonly round: 1 | 2 | null
  /** Where the votes abroad are read: a diaspora scope of the national contest, the Chamber's diaspora contest, or none. */
  readonly abroad: 'scope' | 'contest' | null
  /** Whether the day's counties are read for the county maps. */
  readonly counties: boolean
}

const president = (key: string, date: string, round: 1 | 2 | null, counties = false): TurnoutDaySpec => ({
  key,
  occurrence: `ro:presidential:${date.slice(0, 4)}:${date}`,
  office: 'president',
  contest: true,
  family: 'presidential',
  round,
  abroad: 'scope',
  counties,
})
const european = (key: string, date: string): TurnoutDaySpec => ({
  key,
  occurrence: `ro:european:${date.slice(0, 4)}:${date}`,
  office: 'european_parliament',
  contest: true,
  family: 'european',
  round: null,
  abroad: 'scope',
  counties: true,
})
const chamber = (key: string, date: string, abroad: 'contest' | null, counties = false): TurnoutDaySpec => ({
  key,
  occurrence: `ro:parliamentary:${date.slice(0, 4)}:${date}`,
  office: 'chamber',
  contest: false,
  family: 'parliamentary',
  round: null,
  abroad,
  counties,
})

/** Every day, in date order. */
export const TURNOUT_DAY_SPECS: readonly TurnoutDaySpec[] = [
  president('p1990', '1990-05-20', null),
  chamber('c1990', '1990-05-20', null),
  president('p1992a', '1992-09-27', 1),
  chamber('c1992', '1992-09-27', null),
  president('p1992b', '1992-10-11', 2),
  president('p1996a', '1996-11-03', 1),
  chamber('c1996', '1996-11-03', null),
  president('p1996b', '1996-11-17', 2),
  president('p2000a', '2000-11-26', 1, true),
  chamber('c2000', '2000-11-26', null),
  president('p2000b', '2000-12-10', 2, true),
  president('p2004a', '2004-11-28', 1),
  chamber('c2004', '2004-11-28', null),
  president('p2004b', '2004-12-12', 2),
  european('eu2007', '2007-11-25'),
  chamber('c2008', '2008-11-30', null),
  european('eu2009', '2009-06-07'),
  president('p2009a', '2009-11-22', 1),
  president('p2009b', '2009-12-06', 2),
  chamber('c2012', '2012-12-09', 'contest', true),
  european('eu2014', '2014-05-25'),
  president('p2014a', '2014-11-02', 1, true),
  president('p2014b', '2014-11-16', 2, true),
  chamber('c2016', '2016-12-11', null),
  european('eu2019', '2019-05-26'),
  president('p2019a', '2019-11-10', 1, true),
  president('p2019b', '2019-11-24', 2, true),
  chamber('c2020', '2020-12-06', 'contest', true),
  european('eu2024', '2024-06-09'),
  { key: 'lc2024', occurrence: 'ro:local:2024:2024-06-09', office: 'local_council', contest: false, family: 'local', round: null, abroad: null, counties: true },
  president('p2024', '2024-11-24', 1, true),
  chamber('c2024', '2024-12-01', 'contest', true),
  president('p2025a', '2025-05-04', 1, true),
  president('p2025b', '2025-05-18', 2, true),
]

export type TurnoutDayKey = string

const SPEC_OF = new Map(TURNOUT_DAY_SPECS.map((spec) => [spec.key, spec]))

export function specOf(key: TurnoutDayKey): TurnoutDaySpec {
  const spec = SPEC_OF.get(key)
  if (!spec) throw new Error(`No ballot day ${key}`)
  return spec
}

/** The days whose counties the county maps read, in date order. */
export const COUNTY_DAY_SPECS = TURNOUT_DAY_SPECS.filter(spec => spec.counties).flatMap(spec =>
  spec.office === 'chamber' ? [spec, { ...spec, key: spec.key.replace('c', 's'), office: 'senate' }] : [spec],
)
export const COUNTY_DAYS = COUNTY_DAY_SPECS.map(spec => spec.key)

/** Parliament has two office counts on one ballot day. The national timeline counts that date once. */
export function countyDayLabel(key: TurnoutDayKey): string {
  const year = key.slice(1)
  if (key.startsWith('s')) return t`Senat ${year}`
  if (key.startsWith('c')) return t`Camera ${year}`
  return dayLabel(key)
}

/** A day's ballot date (`YYYY-MM-DD`), from its occurrence key. */
export const dayDate = (key: TurnoutDayKey): string => specOf(key).occurrence.slice(-10)

/** A day as the view names it. */
export function dayLabel(key: TurnoutDayKey): string {
  const spec = specOf(key)
  const year = dayDate(key).slice(0, 4)
  if (spec.family === 'presidential') return spec.round === 1 ? t`Prezidențiale ${year}, turul 1` : spec.round === 2 ? t`Prezidențiale ${year}, turul 2` : t`Prezidențiale ${year}`
  if (spec.family === 'european') return t`Europarlamentare ${year}`
  if (spec.family === 'parliamentary') return t`Parlamentare ${year}`
  return t`Locale ${year}`
}

/** A kind of election as a group of days is headed. */
export const familyLabel = (family: TurnoutFamily): string =>
  ({ presidential: t`Prezidențiale`, european: t`Europarlamentare`, parliamentary: t`Parlamentare`, local: t`Locale` })[family]

/**
 * The days whose round is annulled, as the events named them on 2026-11-29: the mark stands while the events are
 * still loading or fail to load; the page adds any round the events name annulled later.
 */
export const ANNULLED_DAYS: readonly TurnoutDayKey[] = ['p2024']
