import { parseProcurementHubSearch, type ProcurementHubState } from '@/schemas/procurement-hub'
import { linkSearchOf, SEARCH_KEYS, type AnalyticsSearch, type AnalyticsUrlSearch } from './analytics-model'
import { DIRECT_COMPARABLE_FROM, SEAP_WHOLE_YEAR } from './direct-years'
import { allYears } from './home-links'
import { EXPLORER_KEYS } from './legacy-links'

// What the routes check and translate without this module (it builds the explorer's schema).
export { EXPLORER_KEYS, categoryRedirectSearch, cpvCodeParam, isExplorerSearch, siteSearchOf } from './legacy-links'

/**
 * The explorer's addresses (`/procurement/search`, the old
 * `/procurement/analytics`, `/procurement?view=…`, `/achizitii/cautare`) as
 * the analytics page's: the population, the parties, the category, the
 * places, the period, the title's words, the value range, the view as the
 * group-by. What the page has no filter for — the status, the value's
 * quality, the source, the value basis, the map's settings, the order and
 * the page — is left behind, and the page answers without it. A value it
 * cannot read goes on as it came, for the page to say so.
 */




function tipOf(state: ProcurementHubState): string {
  if (state.grain === 'direct_acquisitions') return 'directe'
  // The framework ceilings were the explorer's value basis for the framework agreements.
  if (state.vbasis === 'ceiling') return 'acorduri'
  // A contracts list asked for the frameworks alone is the framework agreements; any other contract grain, the awards.
  const kinds = state.record_kind ?? []
  if (state.grain === 'contracts' && kinds.length === 1 && kinds[0] === 'frameworks') return 'acorduri'
  return 'contracte'
}

/** A CPV filter at the finest level the link gave, as the prefix the page reads: „45", „451", „45000000". */
function cpvOf(state: ProcurementHubState): string | undefined {
  // Several codes go on as they came: joined, their digits would be another one.
  const code = (value: string, length?: number) => (/[,;|]/u.test(value) ? value : value.replace(/-\d$/u, '').replace(/\D/gu, '').slice(0, length))
  if (state.cpv) return code(state.cpv)
  if (state.cpv_category) return code(state.cpv_category, 5)
  if (state.cpv_class) return code(state.cpv_class, 4)
  if (state.cpv_group) return code(state.cpv_group, 3)
  if (state.cpv_division) return code(state.cpv_division, 2)
  return undefined
}

/**
 * The explorer's period in the page's words, read as the explorer read it
 * (`resolveProcurementOverviewPeriod`): every year first, then the months
 * between two days (one day alone runs to the end of the current year: the
 * page stops at the data's cutoff), a year, and — when the link named none —
 * the last year whole in SEAP's data.
 */
function periodOf(state: ProcurementHubState, now: Date): string {
  if (state.period === 'all') return allYears(now)
  if (state.dateFrom || state.dateTo) {
    const from = (state.dateFrom ?? `${DIRECT_COMPARABLE_FROM}-01-01`).slice(0, 7)
    const to = (state.dateTo ?? `${now.getFullYear()}-12-31`).slice(0, 7)
    return `${from}..${to}`
  }
  return String(state.year ?? SEAP_WHOLE_YEAR)
}

/** The view as the group-by: the list is the records, a ranking its axis (a fixed one gives way to the page's next, see `repaired`). */
function groupOf(state: ProcurementHubState): string | undefined {
  if (state.view === 'list') return 'inregistrari'
  if (state.view !== 'rankings') return undefined
  if (state.rankDim === 'supplier') return 'firma'
  if (state.rankDim === 'cpv') {
    const levels: Record<string, string> = { division: 'categorie', group: 'grup', class: 'clasa', category: 'categorie5', code: 'cod' }
    return levels[state.cpvLevel] ?? 'categorie'
  }
  return 'institutie'
}

/**
 * The redirect's search: the explorer's question in the analytics page's
 * words, and what else the link carried (the language, the currency),
 * less the keys in `drop` (the front door's own choices).
 */
export function analyticsRedirectSearch(raw: Readonly<Record<string, unknown>>, drop: ReadonlySet<string> = new Set()): AnalyticsUrlSearch {
  const carried = Object.fromEntries(Object.entries(raw).filter(([key]) => !EXPLORER_KEYS.has(key) && !SEARCH_KEYS.includes(key) && !drop.has(key)))
  // What the link carried goes as the router parsed it (the root route validates its own keys again on arrival).
  return { ...carried, ...analyticsSearchFromExplorer(raw) } as AnalyticsUrlSearch
}

/**
 * A CPV code as the old category addresses took it: 2 to 8 digits, an
 * 8-digit code's check digit („45000000-7") allowed and dropped; anything
 * else is no category (a 404).
 */

/**
 * The analytics page's address for the old CPV category page
 * (`/procurement/categories/$code`, `/achizitii/cpv/$code`): the category
 * as its filter, at the page's own period and grouping, the site's keys
 * kept. A code the page cannot read goes on as it came, for the page to say
 * so.
 */

/** The analytics page's address for an explorer link, normalised as the page writes it. */
export function analyticsSearchFromExplorer(raw: Readonly<Record<string, unknown>>, now: Date = new Date()): AnalyticsUrlSearch {
  const state = parseProcurementHubSearch(raw as Record<string, unknown>)
  const tip = tipOf(state)
  const search: Record<string, string> = { tip }
  const put = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== '') search[key] = String(value)
  }
  put('cumparator', state.authority_cui)
  put('furnizor', state.supplier_cui)
  put('cpv', cpvOf(state))
  // The legacy `county` and `region` the explorer read and ignored stay behind: they never narrowed its answer.
  put('regiune', state.buyerRegion)
  put('judet', state.buyerCounty)
  put('localitate', state.buyerSiruta)
  put('regiune_firma', state.supplierRegion)
  put('judet_firma', state.supplierCounty)
  put('localitate_firma', state.supplierSiruta)
  put('perioada', periodOf(state, now))
  put('titlu', state.q?.trim())
  if (state.valueMin !== undefined || state.valueMax !== undefined) put('valoare', `${state.valueMin ?? ''}..${state.valueMax ?? ''}`)
  put('dupa', groupOf(state))
  // A ranking keeps its basis, the explorer's default (by value) included — where the population has a value to rank by.
  if (state.view === 'rankings') put('masura', state.rankBy === 'count' || tip === 'acorduri' ? 'numar' : 'lei')
  return linkSearchOf(search as AnalyticsSearch)
}
