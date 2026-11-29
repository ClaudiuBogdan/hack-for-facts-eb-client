import { buildCompanyProfileModel, type CompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { CategoryFigure } from './home-categories'
import { DIRECT_COMPARABLE_FROM, type YearPoint } from './home-model'
import type { CountyFigureRow, PartyYears } from './profile-model'
import type { ProfilePeriod } from './profile-period'
import type { ContractPicture, SupplierAwards } from './supplier-awards-model'

export type { AwardPartner, ContractPicture } from './supplier-awards-model'

/**
 * One firm's procurement page (`/procurement/suppliers/$cui`). Two
 * populations, never summed: direct purchases (clean money, without VAT,
 * comparable from 2019) and contract awards (PROC-KB0Z step 1: counted from
 * procurement v3; their money is the money build's, per value kind).
 *
 * The profile is the direct purchases and the registry, read on the server.
 * The contract awards are read in the browser only (every answer is
 * no-store: a winner's code or name can be withdrawn), and joined to the
 * profile in the page's view, with their state: until they are read, or
 * when they cannot be, the page says so and never counts them as none.
 */

export interface GrainFigures {
  readonly count: number | null
  readonly valued: number | null
  readonly value: number | null
}

/** A ranked institution: what the firm got from it in the period. */
export interface ClientRow {
  readonly cui: string
  readonly count: number
  readonly value: number | null
  /** Of the firm's own total, on the ranking's measure. */
  readonly share: number | null
}

export interface ClientRanking {
  readonly rankedBy: 'value' | 'count'
  readonly rows: readonly ClientRow[]
}

/** The other side: the firm's share of the institution's own direct purchases in the period, and whether it led them. */
export interface ClientWeight {
  readonly share: number | null
  readonly first: boolean
}

export interface SupplierProfile {
  readonly cui: string
  /** What the page describes: the last twelve months through SEAP's cutoff, or a calendar year. */
  readonly period: ProfilePeriod
  /** The last complete year. */
  readonly latest: number
  /** The firm's name: the registry's, as the company page writes it; else its own records', else its CUI. */
  readonly name: string
  /** The company registry's record; null for a firm it does not hold (a foreign one) or could not read. */
  readonly registry: PrivateCompanyProfile | null
  /** The registry could not be read: the page says nothing of what the firm is, rather than calling it foreign. */
  readonly registryFailed: boolean
  /**
   * The period's direct purchases, and the institutions they came from. Over
   * the last twelve months the API counts those only through its ranking,
   * cut at a hundred: past it, `clients` is a floor (`clientsAtLeast`).
   */
  readonly direct: GrainFigures & { readonly clients: number | null; readonly clientsAtLeast: boolean }
  /** What the change compares with — the twelve months before, the year before; null for 2019 (legacy SEAP before it) and the year in progress. */
  readonly directPrev: GrainFigures | null
  readonly directYears: readonly YearPoint[]
  readonly cutoff: { readonly direct: string | null; readonly contract: string | null }
  readonly directClients: ClientRanking
  readonly weights: ReadonlyMap<string, ClientWeight>
  readonly clientYears: readonly PartyYears[]
  readonly directCategories: readonly CategoryFigure[]
  /** The direct purchases' buyers' counties. */
  readonly directCounties: readonly CountyFigureRow[]
  readonly directCountiesRankedBy: 'value' | 'count'
  readonly names: ReadonlyMap<string, string>
  /** Some part could not be read (the registry, names, the matrix, the weights, the cutoff): served once, never kept. */
  readonly partial: boolean
  /**
   * The API answered for a withheld code (D6, or not shown by its names view: PROC-DG0B): its figures are empty, and the
   * page is not one for a search engine (owner, D5). Absent for a cleared code.
   */
  readonly withheld?: true
}

/**
 * The contract awards' state on the page: being read; read; none for the
 * code (the API lists awards only for a code it shows and gates, and its
 * refusal never says whether the code won anything); the API serving none
 * now; or a failed read.
 */
export type SupplierAwardsState =
  | { readonly status: 'pending' }
  | { readonly status: 'ready'; readonly awards: SupplierAwards }
  | { readonly status: 'missing' }
  | { readonly status: 'off' }
  | { readonly status: 'failed' }

/** The page's view: the profile, the registry's model, the county the firm sits in, and the contract awards joined. */
export interface SupplierView extends SupplierProfile {
  readonly company: CompanyProfileModel | null
  readonly county: string | null
  readonly awardsState: SupplierAwardsState['status'] | 'before-floor'
  /** The read awards; null until then, and for a period wholly before the floor. */
  readonly awards: SupplierAwards | null
  /** The first award day the API publishes, once read (`YYYY-MM-DD`). */
  readonly awardsFloor: string | null
  /** The awards' picture; empty (count 0) unless read — see `contractsUnavailable`. */
  readonly contracts: ContractPicture
  readonly contractYears: readonly YearPoint[]
  /** The years whose contract awards were counted: any other year's are unknown, never none (before the floor, past the six counted). */
  readonly contractYearsCovered: ReadonlySet<number>
  /** The contract awards are not read (yet, or at all): their figures are unknown, never zero. */
  readonly contractsUnavailable: boolean
  readonly partYear: number | null
  /** The buyers' counties: by direct-purchase money, or — for a firm with none — by its awards read. */
  readonly counties: readonly CountyFigureRow[]
  readonly countiesRankedBy: 'value' | 'count'
  readonly countiesOf: 'direct' | 'contracts'
  readonly categories: { readonly direct: readonly CategoryFigure[]; readonly contract: readonly CategoryFigure[] }
  /** The first year with any record since 2019. */
  readonly firstYear: number | null
}

export const EMPTY_PICTURE: ContractPicture = {
  count: 0,
  valued: 0,
  identityReview: 0,
  undated: 0,
  scanned: 0,
  complete: true,
  together: 0,
  partners: [],
  clients: [],
  buyers: 0,
  largest: [],
  categories: [],
  counties: [],
}

export function supplierView(profile: SupplierProfile, state: SupplierAwardsState = { status: 'pending' }): SupplierView {
  const company = profile.registry ? buildCompanyProfileModel(profile.registry) : null
  const awards = state.status === 'ready' && !state.awards.beforeFloor ? state.awards : null
  const awardsState = state.status === 'ready' && state.awards.beforeFloor ? 'before-floor' : state.status
  const contracts = awards?.picture ?? EMPTY_PICTURE
  const contractYears = state.status === 'ready' ? state.awards.years.filter((point) => point.count !== null) : []
  // The buyers' names the awards give, where the spine's labels have none.
  const names = new Map(profile.names)
  for (const client of contracts.clients) if (client.authority && !names.has(client.code)) names.set(client.code, client.label)
  const part = profile.latest + 1
  const directCounties = profile.directCounties
  // A period with direct purchases is placed by them, even with no county named: never by the awards instead (PROC-001).
  const byDirect = directCounties.length > 0 || (profile.direct.count ?? 0) > 0
  const firstYear = [...profile.directYears, ...contractYears].filter((point) => (point.count ?? 0) > 0).reduce<number | null>((first, point) => (first === null || point.year < first ? point.year : first), null)
  return {
    ...profile,
    names,
    company,
    county: company?.place.countyCode ?? null,
    awardsState,
    awards,
    awardsFloor: state.status === 'ready' ? state.awards.window.floor : null,
    contracts,
    contractYears,
    contractYearsCovered: new Set(contractYears.map((point) => point.year)),
    // A period wholly before the floor publishes no awards: not unknown, but not none either — said apart.
    contractsUnavailable: awards === null,
    partYear: profile.directYears.some((point) => point.year === part) || contractYears.some((point) => point.year === part) ? part : null,
    counties: byDirect ? directCounties : contracts.counties,
    countiesRankedBy: byDirect ? profile.directCountiesRankedBy : 'count',
    countiesOf: byDirect ? 'direct' : 'contracts',
    categories: { direct: profile.directCategories, contract: contracts.categories },
    firstYear,
  }
}

export function clientName(profile: Pick<SupplierProfile, 'names'>, cui: string): string {
  return profile.names.get(cui) ?? cui
}

/** Any record in any year counted, or in the period shown (which may lie outside the years counted). */
export function hasAnyRecord(profile: Pick<SupplierView, 'directYears' | 'contractYears'> & { readonly direct?: { readonly count: number | null }; readonly contracts?: { readonly count: number } }): boolean {
  if ((profile.direct?.count ?? 0) > 0 || (profile.contracts?.count ?? 0) > 0) return true
  return profile.directYears.some((point) => (point.count ?? 0) > 0) || profile.contractYears.some((point) => (point.count ?? 0) > 0)
}

/** Whether the contract awards were counted for every year since 2019: only then can the page say a firm never won one. */
export function contractHistoryWhole(profile: Pick<SupplierView, 'contractYearsCovered' | 'latest' | 'awardsState'>): boolean {
  if (profile.awardsState !== 'ready') return false
  for (let year = DIRECT_COMPARABLE_FROM; year <= profile.latest; year += 1) if (!profile.contractYearsCovered.has(year)) return false
  return true
}

/** The first year whose contract awards were counted; null when none was. */
export function contractHistoryFrom(profile: Pick<SupplierView, 'contractYearsCovered'>): number | null {
  const years = [...profile.contractYearsCovered]
  return years.length > 0 ? Math.min(...years) : null
}

export function isEmptyYear(profile: SupplierView): boolean {
  // Contracts not read (yet, or at all) are not none, nor is a period partly before the floor: the year is not called empty.
  return (profile.direct.count ?? 0) === 0 && profile.contracts.count === 0 && !profile.contractsUnavailable && !profile.awards?.clipped
}

/** The contract clients to show, by number of awards read: authorities only (a person buyer has no page). */
export function contractClients(profile: Pick<SupplierView, 'contracts'>): ClientRanking {
  return {
    rankedBy: 'count',
    rows: profile.contracts.clients.filter((client) => client.authority).map((client) => ({ cui: client.code, count: client.count, value: null, share: client.share })),
  }
}

/** An institution's name, when one is known: a bare CUI is not a name to put in a sentence. */
export function knownClientName(profile: Pick<SupplierProfile, 'names'>, cui: string): string | null {
  return profile.names.get(cui) ?? null
}

/** Whether every award of the period was read: the lists and the joint count are then the period's, not its largest. */
export function scanIsWhole(profile: Pick<SupplierView, 'contracts'>): boolean {
  return profile.contracts.complete
}

/** The clients that bought from the firm in all years but one at most, from its first year through the last complete one. */
export function steadyClients(rows: readonly PartyYears[], from: number, through: number): readonly PartyYears[] {
  const span = through - from + 1
  if (span < 3) return []
  return rows.filter((row) => row.years.filter((point) => point.year >= from && point.year <= through && (point.value ?? 0) > 0).length >= span - 1)
}
