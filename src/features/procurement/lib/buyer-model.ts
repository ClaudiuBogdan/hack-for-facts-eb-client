import type { CategoryFigure } from './home-categories'
import { DIRECT_COMPARABLE_FROM, tidyName, type RecentRecord, type YearPoint } from './home-model'
import type { ProfilePeriod } from './profile-period'
import { daCompanyBucketName, daSupplierBucketName } from './withheld-party'

/**
 * One buyer's procurement page (`/procurement/institutions/$cui`): the shapes
 * the page reads and the pure helpers that name and place the buyer.
 *
 * Money rules as on the front door: direct purchases are the clean money
 * (accepted values, excl. VAT, comparable from 2018); contract money is
 * provisional; a count or a sum the API withheld is null — unknown, never 0.
 */

export interface BuyerIdentity {
  readonly cui: string
  readonly name: string
  /** The name is SEAP's: no register the site reads names the buyer (owner, 25 December 2026). */
  readonly nameFromSeap?: true
  /** The budget platform's entity type (`uat`, `health`, `education`, …); null when it has no record of the buyer. */
  readonly entityType: string | null
  /** A town hall: its territory is a UAT and its residents are its population. */
  readonly isTownHall: boolean
  readonly place: {
    /** `commune` | `town` | `municipality` | `county` | `sector` | … */
    readonly kind: string | null
    readonly name: string
    readonly countyCode: string | null
    readonly countyName: string | null
  } | null
  /** The UAT's residents, for a town hall only. */
  readonly population: { readonly year: number; readonly value: number } | null
  readonly address: string | null
  /** The budget platform publishes its execution: the page links to it. */
  readonly hasBudget: boolean
}

export interface GrainFigures {
  readonly count: number | null
  readonly valued: number | null
  readonly value: number | null
  /** Distinct suppliers (CUIs) with at least one record. */
  readonly suppliers: number | null
}

export interface SupplierFigure {
  readonly cui: string
  readonly count: number
  readonly value: number | null
  /** Share of the scope on the basis the server ranked by. */
  readonly share: number | null
  /** D6 on a direct-purchase supplier (`company` names it). */
  readonly displayKind?: string | null
  /** DA-009: a direct-purchase company's gated name, as the API served it. */
  readonly displayName?: string | null
}

export interface SupplierRanking {
  /** What the server actually ranked by — value only where the spend gate allowed it. */
  readonly rankedBy: 'value' | 'count'
  readonly rows: readonly SupplierFigure[]
  /** The records of every firm past the ranked ones (the API's `other` bucket), when any: said under the list, so its shares add up. */
  readonly rest?: { readonly count: number; readonly value: number | null } | null
}

export interface CountyShare {
  /** The county code (`CJ`, `B`). */
  readonly code: string
  readonly count: number
  readonly value: number | null
  readonly share: number | null
}

export interface ProcedureCount {
  /** SEAP's procedure type, as it spells it. */
  readonly key: string
  readonly count: number
}

export interface MonthFigure {
  /** `YYYY-MM`. */
  readonly month: string
  readonly value: number | null
  readonly count: number | null
}

export interface SupplierYears {
  readonly cui: string
  /** Direct-purchase money per year from 2018 through the last complete year; null when the firm sold nothing that year. */
  readonly years: readonly { readonly year: number; readonly value: number | null }[]
  readonly total: number
}

export interface BuyerProfile {
  readonly identity: BuyerIdentity
  /** What the page describes: the last twelve months through SEAP's cutoff, or a calendar year. */
  readonly period: ProfilePeriod
  /** The last complete year when the read was made; the year after it is the year in progress. */
  readonly latest: number
  /** The buyer's county: the budget platform's, else the one its procurement records carry. */
  readonly county: string | null
  readonly direct: GrainFigures
  /** What the change compares with — the twelve months before, the year before; null for 2019 (legacy SEAP before it) and the year in progress. */
  readonly directPrev: GrainFigures | null
  /**
   * Contract awards only; framework agreements are ceilings, counted apart.
   * A count is of award rows: a contract won by a consortium counts once per
   * member firm, as SEAP publishes it.
   */
  readonly awards: GrainFigures
  readonly frameworks: number | null
  /** Direct purchases per year from 2018, the year in progress through its cutoff month. */
  readonly directYears: readonly YearPoint[]
  /** Contract awards per year from the page's first year (`firstYear`, counts), the year in progress likewise. */
  readonly awardYears: readonly YearPoint[]
  /**
   * The page's first year (owner, 1 December 2026): 2019, or the contract awards' floor year when the API serves an
   * earlier one (`profileFirstYear`), and never after the year the page shows. Its year list and chart start there.
   */
  readonly firstYear: number
  /**
   * Whether the period's direct purchases are published (`directPublishedIn`): not for a year before 2018, which has
   * contract awards only. Such a year reads no direct purchase and says they are published from 2018, never „none".
   */
  readonly directPublished: boolean
  /** The year in progress, when the read kept a column for it. */
  readonly partYear: number | null
  /** The newest month SEAP is complete enough to read, nationally, per population. */
  readonly cutoff: { readonly direct: string | null; readonly contract: string | null }
  /** The period's twelve months of direct purchases (none for a year before 2018). */
  readonly directMonths: readonly MonthFigure[]
  /** Every month of direct purchases since 2018 through the year in progress, whatever the period: the months grid and the typical year. */
  readonly directMonthsAll: readonly MonthFigure[]
  /** The distinct firms it bought from directly, per calendar year since 2018; null when that read failed, was late or was not made. */
  readonly firmsByYear: readonly { readonly year: number; readonly count: number }[] | null
  /** Null while D6 is enforced and the release is off: the API refuses direct purchases' supplier rankings (said, never blank). */
  readonly directSuppliers: SupplierRanking | null
  /**
   * The API's own shares of the period's direct-purchase money (`procurementConcentration`, basis value): the first
   * supplier bucket's and the first five's, a reserved group counted as one bucket. Null when not read (D6, the release off).
   */
  readonly directShares: { readonly top1: number | null; readonly top5: number | null } | null
  readonly awardSuppliers: SupplierRanking
  /** The contract awards'; the direct purchases' are a read of their own (`useProcurementBuyerDirectCategories`). */
  readonly categories: { readonly contract: readonly CategoryFigure[] }
  /** Direct purchases by the supplier's county. */
  readonly supplierCounties: readonly CountyShare[]
  /** Whether the firms' places were read: not with direct acquisitions release 1, which serves none (the band is then left out). */
  readonly supplierPlaces: boolean
  /** What the county shares are of: money, or records where no valued purchase carries a supplier county. */
  readonly supplierCountiesRankedBy: 'value' | 'count'
  /** Contract awards by procedure type, by number. */
  readonly procedures: readonly ProcedureCount[]
  /** Awards past the listed procedure types, or with none recorded: never „all had a notice". */
  readonly proceduresUnlisted: number
  /** Contract suppliers' names by CUI; a CUI the identity spine cannot name is missing. Never a DA supplier's (DA-009). */
  readonly names: ReadonlyMap<string, string>
  /**
   * The year-by-year sellers' names (`supplierYears`) by CUI: the API's gated name on their own buckets of that
   * ranking (DA-009, PROC-B51G), nothing else. A ranking row carries its own (`SupplierFigure.displayName`).
   */
  readonly daNames: ReadonlyMap<string, string>
  /**
   * The year-by-year sellers whose name may link to their pages: those served as a company (root, 24 November 2026;
   * PROC-KR9T). A masked or code-only seller is plain text: its pages name a sole trader in full.
   */
  readonly daLinked: ReadonlySet<string>
  /** The top direct-purchase sellers since 2018, year by year; empty when that read failed. */
  readonly supplierYears: readonly SupplierYears[]
  /** The buyer's direct purchases against its county's: no longer read (the page shows none), always null; kept for the `/development` prototype. */
  readonly countyShare: { readonly county: string; readonly share: number } | null
  /**
   * A read failed — the budget platform's identity, or the follow-up — and the
   * page stands on the rest: it is served, never kept or cached, and read
   * again on the next visit.
   */
  readonly partial: boolean
  /** The follow-up failed: the firms show their CUIs, and the matrix and the county share are left out. */
  readonly namesUnread: boolean
  /** The buyer goes by its CUI because a read that could name it failed, not because nothing names it. */
  readonly nameUnread?: true
}

export interface BuyerRecords {
  /** The period's largest direct purchases. */
  readonly direct: readonly RecentRecord[]
}

// ───────────────────────────────────────────────────────── the buyer ──

const PLACE_PREFIX = /^(ORA[SȘŞ](UL)?|MUNICIPIU(L)?|COMUN(A|Ă)|JUDE[TȚŢ](UL)?)\s+/i
const PLACE_WORD: Readonly<Record<string, string>> = { commune: 'Comuna', town: 'Orașul', municipality: 'Municipiul', county: 'Județul' }

/**
 * A town hall is named by its territory, which the budget platform spells
 * with diacritics („Orașul Otopeni", not the registry's „ORASUL OTOPENI");
 * anyone else keeps its registry name, set in reading case.
 */
export function buyerName(organization: string, place: { readonly kind: string | null; readonly name: string } | null, townHall: boolean): string {
  if (townHall && place?.kind === 'sector' && /^SECTOR/i.test(place.name)) return tidyName(place.name.toLocaleUpperCase('ro-RO'))
  const word = place?.kind ? PLACE_WORD[place.kind] : undefined
  if (!townHall || !place || !word) return tidyName(organization)
  const bare = place.name.replace(PLACE_PREFIX, '').trim()
  return bare ? `${word} ${tidyName(bare.toLocaleUpperCase('ro-RO'))}` : tidyName(organization)
}

const EMPTY_FIELD = /^(Bloc\/Scara|Sector|Numar|Cod postal)\s*-?$/i

/**
 * The reference address without its empty form fields („Bloc/Scara , Sector ,")
 * and the county it opens with: „Str. 23 August, nr. 10, 75100".
 */
export function tidyAddress(address: string | null): string | null {
  if (!address) return null
  const parts = address
    .split(',')
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter((part) => part !== '' && !EMPTY_FIELD.test(part))
    .map((part) =>
      part
        .replace(/^Numar\s+/i, 'nr. ')
        .replace(/^Cod postal\s+/i, '')
        .replace(/^Bloc\/Scara\s+/i, 'bl. ')
        .replace(/^Sector\s+/i, 'sector ')
        .replace(/^STRADA\s+/i, 'Str. ')
        .replace(/^BULEVARD(UL)?\s+/i, 'Bd. ')
        .replace(/^[SȘ]OSEA(UA)?\s+/i, 'Șos. ')
        .replace(/^CALEA\s+/i, 'Calea ')
        .replace(/^PIATA\s+/i, 'Piața '),
    )
    // A street in capitals reads in reading case, as names do.
    .map((part) => tidyName(part))
  // The county opens the address and the page says it already.
  const rest = parts.slice(1)
  return rest.length > 0 ? rest.join(', ') : null
}

/** Direct-purchase lei per resident, for a town hall whose population is known. */
export function perResident(profile: BuyerProfile): number | null {
  const people = profile.identity.isTownHall ? profile.identity.population?.value : null
  return people && people > 0 && profile.direct.value !== null ? profile.direct.value / people : null
}

/**
 * Any record since 2018: a direct purchase or a contract award in any year,
 * or a framework agreement in the year shown. A CUI without one (a supplier's,
 * a mistyped one) is not a buyer's page.
 */
export function hasAnyRecord(profile: BuyerProfile): boolean {
  return [...profile.directYears, ...profile.awardYears].some((point) => (point.count ?? 0) > 0) || (profile.frameworks ?? 0) > 0
}

/** The period had no record at all: the page says so once instead of seven empty bands. */
export function isEmptyYear(profile: BuyerProfile): boolean {
  // Contracts unread (the API abstaining) are unknown, not none: such a year is never said empty.
  return (profile.direct.count ?? 0) === 0 && profile.awards.count === 0 && (profile.frameworks ?? 0) === 0
}

/**
 * The firms that sold to the buyer in (nearly) every year since 2018 — all
 * but one year at most. A standing relationship, stated, not judged.
 */
export function steadySellers(rows: readonly SupplierYears[], through: number): readonly SupplierYears[] {
  const span = through - DIRECT_COMPARABLE_FROM + 1
  if (span < 3) return []
  return rows.filter((row) => row.years.filter((point) => point.year <= through && point.value !== null && point.value > 0).length >= span - 1)
}

/** A year-by-year seller's label: only as its bucket was shown (`daNames`, DA-009); its code, said as missing from the registry, without one. */
export function daSupplierName(profile: Pick<BuyerProfile, 'daNames'>, cui: string): string {
  return daCompanyBucketName({ key: cui, displayName: profile.daNames.get(cui) ?? null })
}

/** A direct-purchase ranking row's label: as its own bucket was served, never another ranking's (DA-009). */
export function daRowName(row: Pick<SupplierFigure, 'cui' | 'displayName' | 'displayKind'>): string {
  return daSupplierBucketName({ key: row.cui, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null })
}
