import {
  POPULATIONS,
  cpvLevelOf,
  queryOf,
  repaired,
  sameGroup,
  searchOf,
  takesFilter,
  urlSearchOf,
  type AnalyticsUrlSearch,
  type AxisId,
  type Filter,
  type GroupBy,
  type Period as AnalyticsPeriod,
  type PopulationId,
  type Query,
} from './analytics-model'
import { isCaWinnerCode } from './contract-award-identity'
import { READER_CATEGORIES, type ReaderCategory } from './home-categories'
import { DIRECT_COMPARABLE_FROM } from './home-model'
import type { ProfilePeriod } from './profile-period'

/**
 * The supplier page's links into `/procurement/analytics`, each a question
 * built as the analytics page's own `Query` and written by its own
 * `urlSearchOf` — never a hand-written address.
 *
 * A link is offered only when the analytics page can answer exactly what it
 * says. There is no link (`null`), never a wider answer, for:
 * - a filter the population refuses (`takesFilter`: the buyer's county on
 *   contracts and framework agreements, PROC-003);
 * - a party code that is not a company's or an institution's fiscal code (two
 *   to ten digits): a person's code never travels in an address (D6), nor one
 *   the API serves masked or withholds — callers pass only the codes the API's
 *   display rules gave a link for;
 * - a value the analytics address cannot read back, or a layout it would
 *   replace with another.
 */

export type LinkGroup = 'inregistrari' | 'firma' | 'institutie' | 'categorie' | 'an' | 'luna'

const GROUPS: Readonly<Record<LinkGroup, GroupBy>> = {
  inregistrari: { axis: 'inregistrari' },
  firma: { axis: 'furnizor', level: 'cui' },
  institutie: { axis: 'cumparator', level: 'cui' },
  categorie: { axis: 'cpv', level: 'diviziune' },
  an: { axis: 'timp', bucket: 'year' },
  luna: { axis: 'timp', bucket: 'month' },
}

/** A page's period, one calendar year, a run of months (`YYYY-MM`, both ends in), or every year the platform compares (`all`). */
export type LinkPeriod = ProfilePeriod | number | 'all' | { readonly months: readonly [string, string] }

/** The years the platform compares, through a month (SEAP's cutoff) — what the page's own charts draw — or through the current year. */
export function comparableYears(through: string | null): LinkPeriod {
  return through ? { months: [`${DIRECT_COMPARABLE_FROM}-01`, through] } : 'all'
}

/** One year as the page counts it: the year in progress through SEAP's cutoff, any other whole. */
export function yearThrough(year: number, through: string | null): LinkPeriod {
  return through && through.startsWith(`${year}-`) ? { months: [`${year}-01`, through] } : year
}

export interface AnalyticsAsk {
  readonly tip: PopulationId
  readonly period: LinkPeriod
  /** The supplier's fiscal code; `null` is a code that must not travel (`linkCodeOf`): the question then has no link. */
  readonly furnizor?: string | null
  readonly cumparator?: string
  /** A CPV prefix (a division's two digits through a code's eight). */
  readonly cpv?: string
  /** The buyer's county code. */
  readonly judet?: string
  readonly dupa: LinkGroup
}

/** The page's period in the analytics page's terms: its months when it stops at SEAP's cutoff, else its year. */
function periodOf(period: LinkPeriod, now: Date): AnalyticsPeriod {
  if (period === 'all') return { kind: 'months', from: `${DIRECT_COMPARABLE_FROM}-01`, to: `${now.getFullYear()}-12` }
  if (typeof period === 'number') return { kind: 'year', year: period }
  if ('months' in period) return { kind: 'months', from: period.months[0], to: period.months[1] }
  return period.through ? { kind: 'months', from: period.from, to: period.through } : { kind: 'year', year: period.year }
}

/**
 * The page's own code as a link may carry it: null for a code the API answered as withheld (D6, or not shown by its
 * names view — PROC-DG0B), so no address the page writes names it.
 */
export function linkCodeOf(profile: { readonly cui: string; readonly withheld?: true }): string | null {
  return profile.withheld ? null : profile.cui
}

/** The address of a question, or null when the analytics page cannot answer exactly it. */
export function analyticsLinkOf(ask: AnalyticsAsk, now: Date = new Date()): AnalyticsUrlSearch | null {
  // D6: only a company's or an institution's fiscal code is ever written into an address.
  if ((ask.furnizor !== undefined && (ask.furnizor === null || !isCaWinnerCode(ask.furnizor))) || (ask.cumparator !== undefined && !isCaWinnerCode(ask.cumparator))) return null
  const filters: Partial<Record<AxisId, Filter>> = {}
  if (ask.furnizor) filters.furnizor = { level: 'cui', values: [ask.furnizor] }
  if (ask.cumparator) filters.cumparator = { level: 'cui', values: [ask.cumparator] }
  if (ask.judet) filters.loc = { level: 'judet', values: [ask.judet] }
  if (ask.cpv) {
    const level = cpvLevelOf(ask.cpv)
    if (!level) return null
    filters.cpv = { level: level.id, values: [ask.cpv] }
  }
  const asked = Object.keys(filters) as AxisId[]
  if (asked.some((key) => !takesFilter(ask.tip, key))) return null
  const dupa = GROUPS[ask.dupa]
  const query: Query = repaired({ tip: ask.tip, period: periodOf(ask.period, now), filters, titlu: null, valoare: null, dupa, masura: POPULATIONS[ask.tip].defaultMeasure })
  // What the analytics page reads back from the address must be the question asked: every filter kept (a value its
  // address cannot read is dropped there, and would widen the answer), and the layout the link names.
  const back = queryOf(searchOf(query))
  if (asked.some((axis) => back.filters[axis]?.values[0] !== filters[axis]?.values[0])) return null
  if (!sameGroup(back.dupa, dupa)) return null
  return urlSearchOf(query)
}

/**
 * The one CPV prefix a reader's category is, when it is exactly one: a
 * category of several prefixes, or one that leaves a finer prefix to another
 * category („Alte lucrări de construcții" is division 45 without roads,
 * networks and buildings), has no single code the analytics page could
 * filter by without counting something else than the row.
 */
export function exactPrefixOf(category: ReaderCategory): string | null {
  const [prefix, ...more] = category.prefixes
  if (!prefix || more.length > 0 || !cpvLevelOf(prefix)) return null
  const shared = READER_CATEGORIES.some((other) => other.key !== category.key && other.prefixes.some((theirs) => theirs.startsWith(prefix)))
  return shared ? null : prefix
}
