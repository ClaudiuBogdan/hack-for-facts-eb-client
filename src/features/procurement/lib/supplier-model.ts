import { t } from '@lingui/core/macro'
import { buildCompanyProfileModel, type CompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { isPersonCode } from './buyer-links'
import type { CategoryFigure } from './home-categories'
import { DIRECT_COMPARABLE_FROM, type YearPoint } from './home-model'
import type { CountyFigureRow, PartyYears } from './profile-model'
import { periodYear, type ProfilePeriod } from './profile-period'
import type { ContractPicture, SupplierAwards } from './supplier-awards-model'

export type { AwardPartner, ContractPicture } from './supplier-awards-model'

/**
 * One firm's procurement page (`/procurement/suppliers/$cui`). Two
 * populations, never summed: direct purchases (clean money, without VAT,
 * comparable from 2018) and contract awards (PROC-KB0Z step 1: counted from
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

/** One month of the firm's direct purchases (`YYYY-MM`); a measure the API gave none for is null. */
export interface MonthFigure {
  readonly month: string
  readonly value: number | null
  readonly count: number | null
}

/**
 * The period's contract awards by procedure type, as the analysis counts them (standalone contracts, framework
 * agreements apart): read in the browser only, beside the awards.
 */
export interface ProcedureMix {
  /** The API answered: an abstained breakdown's empty buckets are no answer. */
  readonly served: boolean
  readonly rows: readonly { readonly key: string; readonly count: number }[]
  /** Awards past the listed procedures, or with none on record. */
  readonly unlisted: number
  /** The awards the analysis counts in the period: the mix's own denominator. */
  readonly total: number
}

/** Whose page it is, when the profile itself could not be read: the firm's name, and whether it sold directly (else its contract awards decide its robots line). */
export interface SupplierNamed {
  readonly name: string
  readonly soldDirectly: boolean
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
  /** The firm goes by its CUI because a read that could name it failed (the registry's, or the labels'), not because nothing names it. */
  readonly nameUnread?: true
  /**
   * The period's direct purchases, and the institutions they came from. Over
   * the last twelve months the API counts those only through its ranking,
   * cut at a hundred: past it, `clients` is a floor (`clientsAtLeast`).
   */
  readonly direct: GrainFigures & { readonly clients: number | null; readonly clientsAtLeast: boolean }
  /** What the change compares with — the twelve months before, the year before; null for 2018 (legacy SEAP before it) and the year in progress. */
  readonly directPrev: GrainFigures | null
  readonly directYears: readonly YearPoint[]
  /** The direct purchases month by month since 2018, as read (the years above are their sums): the months after `cutoff.direct` are still filling. */
  readonly directMonths: readonly MonthFigure[]
  /** Distinct institutions with a direct purchase from the firm per calendar year, the year in progress through the cutoff; null when the read failed. */
  readonly buyersByYear: readonly { readonly year: number; readonly count: number }[] | null
  readonly cutoff: { readonly direct: string | null; readonly contract: string | null }
  readonly directClients: ClientRanking
  readonly weights: ReadonlyMap<string, ClientWeight>
  readonly clientYears: readonly PartyYears[]
  readonly directCategories: readonly CategoryFigure[]
  /** The direct purchases' buyers' counties. */
  readonly directCounties: readonly CountyFigureRow[]
  readonly directCountiesRankedBy: 'value' | 'count'
  readonly names: ReadonlyMap<string, string>
  /** Some part could not be read (the registry, names, the matrix, the weights, the institutions per year, the cutoff): served once, never kept. */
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
  /** The first year with any record since 2018. */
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
    firstYear,
  }
}

export function clientName(profile: Pick<SupplierProfile, 'names'>, cui: string): string {
  return profile.names.get(cui) ?? cui
}

/** The same as a list or a figure prints it: a person who buys is not named, nor is the code printed. */
export function clientLabel(profile: Pick<SupplierProfile, 'names'>, cui: string): string {
  return isPersonCode(cui) ? t`Cumpărător nepublicat` : clientName(profile, cui)
}

/** Any record in any year counted, or in the period shown (which may lie outside the years counted). */
export function hasAnyRecord(profile: Pick<SupplierView, 'directYears' | 'contractYears'> & { readonly direct?: { readonly count: number | null }; readonly contracts?: { readonly count: number } }): boolean {
  if ((profile.direct?.count ?? 0) > 0 || (profile.contracts?.count ?? 0) > 0) return true
  return profile.directYears.some((point) => (point.count ?? 0) > 0) || profile.contractYears.some((point) => (point.count ?? 0) > 0)
}

/**
 * The years whose number of awards is known: those read by year, and the page's own year from the period's count, the same
 * count of the same days. Not for the last twelve months, the year in progress, or a year the first published day cuts.
 */
export function countedYearsOf({ period, awards, contractYears, contractYearsCovered }: Pick<SupplierView, 'period' | 'awards' | 'contractYears' | 'contractYearsCovered'>): readonly YearPoint[] {
  const year = periodYear(period)
  if (year === null || contractYearsCovered.has(year) || period.through !== null || awards === null || awards.clipped) return contractYears
  return [...contractYears, { year, count: awards.picture.count, value: null }]
}

/** Whether the contract awards were counted for every year since 2018: only then can the page say a firm never won one. */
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
  return profile.direct.count === 0 && profile.contracts.count === 0 && !profile.contractsUnavailable && !profile.awards?.clipped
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

/** The firm's typical year: each calendar month's share of a year's direct-purchase money, averaged over complete years. */
export interface Seasonality {
  /** Twelve shares, January first; they sum to 1. */
  readonly shares: readonly number[]
  /** The complete years averaged, oldest first. */
  readonly years: readonly number[]
  /** The month with the largest share, 0 for January. */
  readonly peak: number
}

/** Fewer complete years with sales than this and a „typical year" is one year's accident. */
const SEASON_YEARS = 2
/** Fewer purchases a year than this, on average over those years, and one purchase makes a month „the largest". */
const SEASON_PURCHASES = 24

/**
 * When in the year the firm sells: for every complete year with direct-purchase money (2018 through `latest`), each
 * month's share of that year, then the mean of those shares — so a large year does not speak for the small ones.
 * A year is complete when SEAP's cutoff covers its December: in January, with SEAP complete through November, last
 * year is not; with no cutoff known, neither is `latest`. Null with fewer than two such years, or with fewer than
 * `SEASON_PURCHASES` a year on average; a month whose number is not given leaves the average unknown, not low.
 */
export function seasonalityOf(months: readonly MonthFigure[], latest: number, cutoff: string | null): Seasonality | null {
  const through = cutoff ?? `${latest - 1}-12`
  const byYear = new Map<number, number[]>()
  let purchases: number | null = 0
  for (const point of months) {
    const year = Number(point.month.slice(0, 4))
    const month = Number(point.month.slice(5, 7))
    if (year < DIRECT_COMPARABLE_FROM || year > latest || `${year}-12` > through || !(month >= 1 && month <= 12) || (point.value ?? 0) <= 0) continue
    const row = byYear.get(year) ?? Array.from({ length: 12 }, () => 0)
    row[month - 1] = point.value ?? 0
    byYear.set(year, row)
    purchases = purchases === null || point.count === null ? null : purchases + point.count
  }
  const years = [...byYear.keys()].sort((a, b) => a - b)
  if (years.length < SEASON_YEARS || (purchases !== null && purchases / years.length < SEASON_PURCHASES)) return null
  const shares = Array.from({ length: 12 }, (_, index) => {
    const parts = years.map((year) => {
      const row = byYear.get(year) ?? []
      const total = row.reduce((sum, value) => sum + value, 0)
      return total > 0 ? (row[index] ?? 0) / total : 0
    })
    return parts.reduce((sum, value) => sum + value, 0) / years.length
  })
  return { shares, years, peak: shares.indexOf(Math.max(...shares)) }
}
