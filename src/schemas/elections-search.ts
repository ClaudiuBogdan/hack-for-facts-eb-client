import { z } from 'zod'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'

/**
 * The `/alegeri` routes' URL contract: their search params, the keys and
 * offices they accept, and the vocabularies those share with the API's shapes
 * in `elections-catalog.ts` (which builds its schemas from them and
 * re-exports this module). Apart from it so that the route files, which every
 * page loads, carry only this; and lazy, so nothing here is built until an
 * `/alegeri` route is matched. See `docs/route-contracts.md`.
 */

/** The page size every list reads with: the API's own default, within its bound of 100. */
export const ELECTIONS_PAGE_SIZE = 20

/**
 * The last page these reads can ask for: GraphQL's largest `Int` (a signed
 * 32-bit integer; a larger page fails the request before the API reads it).
 * It is the tighter of the two bounds: the API's own, that `(page - 1) ×
 * pageSize` stay a safe integer, allows far more (`elections-catalog.test.ts`
 * keeps it so).
 */
export const ELECTIONS_MAX_PAGE = 2_147_483_647

/** The API's bound for an event or contest key. */
const MAX_KEY_LENGTH = 512

/** The type of place an office covers: a UAT (by SIRUTA), a county, the diaspora, or the country. */
export const ELECTION_PLACE_TYPES = ['uat', 'county', 'national', 'diaspora'] as const
export type ElectionPlaceType = (typeof ELECTION_PLACE_TYPES)[number]

/** The API's office grammar (`mayor`, `county_council`, a qualified `office:part`), within its length bound. */
const OFFICE = /^[a-z][a-z0-9_]*(?::[a-z0-9_]+)?$/u
const MAX_OFFICE_LENGTH = 64
/** A county code as the API filters by it (`CJ`, `B`). */
const COUNTY_CODE = /^[A-Z]{1,2}$/u
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u

/** The API's rule for an opaque value: non-empty, bounded, no control characters. Nothing else is checked or changed. */
function isOpaqueText(value: string, maxLength: number): boolean {
  // eslint-disable-next-line no-control-regex -- Rejecting control characters is the point.
  return value.length > 0 && value.length <= maxLength && !/[\u0000-\u001f\u007f]/u.test(value)
}

/** An event or contest key the API can look up. Any other key names no record: the page answers 404 without asking. */
export function isElectionRecordKey(value: string): boolean {
  return isOpaqueText(value, MAX_KEY_LENGTH)
}

/** An office the API's filter accepts. */
export function isElectionOffice(value: string): boolean {
  return value.length <= MAX_OFFICE_LENGTH && OFFICE.test(value)
}

const pageParam = () => z.number().int().min(1).max(ELECTIONS_MAX_PAGE).optional().catch(undefined)

/** `/alegeri`: the page. The API filters events by nothing else. */
export const electionsCatalogSearchSchema = lazySchema(() => z.object({ pagina: pageParam() }).catch({}))
export type ElectionsCatalogSearch = LazyOutput<typeof electionsCatalogSearchSchema>

export function parseElectionsCatalogSearch(search: unknown): ElectionsCatalogSearch {
  return electionsCatalogSearchSchema.parse(search ?? {})
}

/**
 * `/alegeri`, the front door: it reads no key. The list it held before read `pagina`; an old link with it lands on
 * the bare page. The key is returned as `undefined` so the root's passthrough does not keep it in the address, and
 * nothing throws (a validator that throws answers the server render with a 500).
 */
export type ElectionsFrontDoorSearch = { readonly pagina?: undefined }

export function parseElectionsFrontDoorSearch(_search: unknown): ElectionsFrontDoorSearch {
  return { pagina: undefined }
}

/**
 * `/alegeri/$electionKey`: the ballot day by its date (its identity within
 * the event; none is the event's first day), then that day's contests by
 * office, place type and county, each one exact value the API accepts, and
 * the page.
 */
export const electionContestsSearchSchema = lazySchema(() =>
  z
    .object({
      data: z.string().regex(ISO_DATE).optional().catch(undefined),
      functie: z.string().refine(isElectionOffice).optional().catch(undefined),
      total: z.string().refine(isElectionOffice).optional().catch(undefined),
      zona: z.string().regex(COUNTY_CODE).optional().catch(undefined),
      arie: z.enum(ELECTION_PLACE_TYPES).optional().catch(undefined),
      judet: z.string().regex(COUNTY_CODE).optional().catch(undefined),
      pagina: pageParam(),
    })
    .catch({}),
)
export type ElectionContestsSearch = LazyOutput<typeof electionContestsSearchSchema>

export function parseElectionContestsSearch(search: unknown): ElectionContestsSearch {
  return electionContestsSearchSchema.parse(search ?? {})
}

/**
 * `/alegeri/analize`: the view (`tip`), the section within it (`dupa`) and the
 * county (`judet`). The vocabularies are plain keys, so the route carries no
 * labels or icons; the page names them. Every key is returned, an unreadable
 * one as `undefined`: the root's search is merged under a child's, and a key
 * left out would keep its raw value. The Hartă view adds the election (`alegere`) and the party (`partid`) it maps.
 */
export const ELECTIONS_ANALYTICS_VIEWS = {
  partide: ['timp', 'fise', 'castiguri', 'ponderi', 'clasament'],
  mandate: ['primarii', 'alegeri', 'consiliu', 'judete', 'consilieri'],
  harta: ['putere', 'schimbare', 'primarii', 'fluxuri', 'prezenta', 'diferente'],
  prezenta: ['timp', 'judete', 'localitati', 'strainatate', 'tip'],
  curse: ['diferente', 'stranse', 'candidati', 'tip'],
  referendum: ['rezultate', 'harta', 'prezenta'],
} as const
export type ElectionsAnalyticsView = keyof typeof ELECTIONS_ANALYTICS_VIEWS
export const ELECTIONS_ANALYTICS_VIEW_ORDER: readonly ElectionsAnalyticsView[] = ['partide', 'mandate', 'harta', 'prezenta', 'curse', 'referendum']
/** The view a bare address opens: the one drawn first. */
export const ELECTIONS_ANALYTICS_DEFAULT_VIEW: ElectionsAnalyticsView = 'mandate'

/** The 41 counties and București, by the codes the API writes. */
const COUNTY_CODES: readonly string[] = [
  'AB', 'AR', 'AG', 'BC', 'BH', 'BN', 'BT', 'BR', 'BV', 'B', 'BZ', 'CL', 'CS', 'CJ', 'CT', 'CV', 'DB', 'DJ', 'GL', 'GR', 'GJ',
  'HR', 'HD', 'IL', 'IS', 'IF', 'MM', 'MH', 'MS', 'NT', 'OT', 'PH', 'SJ', 'SM', 'SB', 'SV', 'TR', 'TM', 'TL', 'VL', 'VS', 'VN',
]

/**
 * The Hartă view's election (`alegere`): every election the API serves by county, which the Putere map switches
 * between by kind, newest first within each (owner, 30 November 2026): the Chamber (`c`), the European Parliament
 * (`eu`), the county councils (`cj`), the local councils (`lc`) and the presidential rounds (`p`, `a`/`b` the first
 * and the second round). The one list: the map's code reads its kinds and ballot days from it.
 */
export const ELECTIONS_MAP_BALLOTS = [
  'c2024', 'c2020', 'c2012', 'eu2024', 'eu2019', 'eu2014', 'eu2009', 'eu2007', 'cj2024', 'cj2020', 'cj2016', 'cj2012', 'cj2004', 'lc2024', 'lc2020', 'lc2016', 'lc2012', 'lc2004', 's2024', 's2020', 'm2024', 'm2020', 'm2016', 'm2012', 'm2004b', 'm2004a',
  'p2025b', 'p2025a', 'p2024a', 'p2019b', 'p2019a', 'p2014b', 'p2014a', 'p2000b', 'p2000a',
  'r2019a', 'r2019b', 'r2018', 'r2012', 'r2009a', 'r2009b', 'r2007b', 'r2007a', 'r2003',
] as const
export type ElectionsMapBallotKey = (typeof ELECTIONS_MAP_BALLOTS)[number]
/**
 * The local-council and mayor ballots whose returns carry a county vote breakdown and party keys for a locality map:
 * the Putere map offers only these of their kinds. A new local ballot added above stays hidden until it is listed here.
 */
export const ELECTIONS_LOCAL_POWER_BALLOTS: readonly ElectionsMapBallotKey[] = ['lc2024', 'm2024']
/** The Hartă view's party (`partid`): a party line's key (`src/features/elections/analytics/lib/lines.ts`). */
export const ELECTIONS_MAP_PARTIES = [
  'psd', 'pnl', 'pdl', 'usr', 'udmr', 'aur', 'pmp', 'alde', 'pro', 'prm', 'adu', 'psdpnl', 'sos', 'pot',
  'fdsn', 'fsn', 'cdr', 'cdr2000', 'punr', 'psm', 'pdar', 'pdsr', 'pdsr2000', 'usd', 'pd', 'apr', 'psdpur', 'da', 'psdpc', 'pngcd', 'pld', 'usl', 'ard', 'ppdd', 'psdunprpc', 'reper', 'pur',
] as const
export type ElectionsMapParty = (typeof ELECTIONS_MAP_PARTIES)[number]

/**
 * The Referendumuri view's question (`referendum`, owner, 1 December 2026): the national referendums, newest first; a
 * day with two questions as `a`/`b` (2009, 2019), and the two 2007 days as `a` (May) and `b` (November).
 */
export const ELECTIONS_REFERENDUMS = ['r2019a', 'r2019b', 'r2018', 'r2012', 'r2009a', 'r2009b', 'r2007b', 'r2007a', 'r2003', 'r1991'] as const
export type ElectionsReferendumKey = (typeof ELECTIONS_REFERENDUMS)[number]
/**
 * The Curse view's year (`an`, owner, 1 December 2026): the local elections' mayor races, newest first; 2004 by round
 * (`b` the runoffs, `a` the first round). Only 2016 still lacks complete rankings. A
 * plain year is a number, as the router reads `an=2016` and writes it back bare (a string would come back quoted).
 */
export const ELECTIONS_CURSE_YEARS = [2024, 2020, 2016, 2012, '2004b', '2004a'] as const
export type ElectionsCurseYear = (typeof ELECTIONS_CURSE_YEARS)[number]
/** The questions the address can name: 1991 is served nationally only, so no map or county turnout opens on it. */
const REFERENDUM_ADDRESS: readonly Exclude<ElectionsReferendumKey, 'r1991'>[] = ['r2019a', 'r2019b', 'r2018', 'r2012', 'r2009a', 'r2009b', 'r2007b', 'r2007a', 'r2003']

export const MAYORALTY_PAIRS = ['2004-2012', '2012-2016', '2016-2020', '2020-2024', '2016-2024'] as const
const UNAVAILABLE_PAIRS = ['2004-2020', '2012-2020'] as const
export type MayoraltyPair = (typeof MAYORALTY_PAIRS)[number] | (typeof UNAVAILABLE_PAIRS)[number]
export const DEFAULT_MAYORALTY_PAIR = '2020-2024'

export function isAvailableMayoraltyPair(pair: MayoraltyPair): boolean {
  return oneOf(MAYORALTY_PAIRS, pair) !== undefined
}

export type ElectionsAnalyticsSearch = {
  readonly raspuns?: 'da' | 'nu'
  readonly intindere?: 'tara'
  readonly nivel?: 'localitati' | 'judete'
  readonly scrutin?: ElectionsMapBallotKey
  readonly pereche: MayoraltyPair | undefined
  readonly tip: ElectionsAnalyticsView | undefined
  readonly dupa: string | undefined
  readonly judet: string | undefined
  /** Hartă only: the election and the party the maps draw; another view drops both. */
  readonly alegere: ElectionsMapBallotKey | undefined
  readonly partid: ElectionsMapParty | undefined
  /** Hartă only, a presidential round: the candidate the map draws, by place in the national vote (1 = most voted). */
  readonly candidat: number | undefined
  /** Referendumuri only: the question its map and turnout draw. */
  readonly referendum: ElectionsReferendumKey | undefined
  /** Curse only: the local elections' year its races are read from. */
  readonly an: ElectionsCurseYear | undefined
}

const isView = (value: unknown): value is ElectionsAnalyticsView => typeof value === 'string' && Object.prototype.hasOwnProperty.call(ELECTIONS_ANALYTICS_VIEWS, value)
const oneOf = <T extends string>(values: readonly T[], value: unknown): T | undefined => (typeof value === 'string' && (values as readonly string[]).includes(value) ? (value as T) : undefined)

/** A Curse year as the address holds it: a number for a plain year (a quoted one read as the same), a round as text. */
const curseYearOf = (value: unknown): ElectionsCurseYear | undefined => {
  const year = typeof value === 'string' && /^\d{4}$/u.test(value) ? Number(value) : value
  return (ELECTIONS_CURSE_YEARS as readonly unknown[]).includes(year) ? (year as ElectionsCurseYear) : undefined
}

/** A candidate's place, written bare or as text: a whole number from 1 to 40 (a round has at most 14 candidates). */
const placeOf = (value: unknown): number | undefined => {
  const place = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/u.test(value) ? Number(value) : Number.NaN
  return Number.isInteger(place) && place >= 1 && place <= 40 ? place : undefined
}

export function parseElectionsAnalyticsSearch(search: unknown): ElectionsAnalyticsSearch {
  const raw = (search ?? {}) as Record<string, unknown>
  const tip = isView(raw.tip) ? raw.tip : undefined
  const tabs: readonly string[] = ELECTIONS_ANALYTICS_VIEWS[tip ?? ELECTIONS_ANALYTICS_DEFAULT_VIEW]
  const dupa = typeof raw.dupa === 'string' && tabs.includes(raw.dupa) ? raw.dupa : undefined
  const judet = typeof raw.judet === 'string' && COUNTY_CODES.includes(raw.judet) ? raw.judet : undefined
  const map = tip === 'harta'
  const year = curseYearOf(raw.an)
  return {
    tip,
    dupa,
    judet,
    // No default here: a default written into the search would redirect every bare Hartă link (the page applies it).
    raspuns: map && oneOf(REFERENDUM_ADDRESS, raw.alegere) ? oneOf(['da', 'nu'] as const, raw.raspuns) : undefined,
    intindere: map && raw.nivel === 'localitati' && !judet && raw.intindere === 'tara' ? 'tara' : undefined,
    nivel: map ? oneOf(['localitati', 'judete'] as const, raw.nivel) : undefined,
    scrutin: map ? oneOf(ELECTIONS_MAP_BALLOTS, raw.scrutin) : undefined,
    pereche: map ? (oneOf(MAYORALTY_PAIRS, raw.pereche) ?? oneOf(UNAVAILABLE_PAIRS, raw.pereche)) : undefined,
    alegere: map ? oneOf(ELECTIONS_MAP_BALLOTS, raw.alegere) : undefined,
    partid: map ? oneOf(ELECTIONS_MAP_PARTIES, raw.partid) : undefined,
    candidat: map ? placeOf(raw.candidat) : undefined,
    referendum: tip === 'referendum' ? oneOf(REFERENDUM_ADDRESS, raw.referendum) : undefined,
    an: tip === 'curse' || (map && (year === 2024 || year === 2020 || year === 2012 || year === '2004b' || year === '2004a')) ? year : undefined,
  }
}

/** Optional reporting area within the contest. The contest's own jurisdiction is the default. */
export function parseElectionScopeSearch(search: unknown): { loc?: string } {
  if (typeof search !== 'object' || search === null || !('loc' in search)) return { loc: undefined }
  const loc = search.loc
  return typeof loc === 'string' && loc.length <= MAX_KEY_LENGTH && /^(?:national|diaspora|county:[A-Z]{1,2}|uat:[1-9][0-9]*)$/u.test(loc)
    ? { loc }
    : { loc: undefined }
}
