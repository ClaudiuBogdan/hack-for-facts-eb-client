import { isCaWinnerCode } from './contract-award-identity'
export { authorityNameOf, isCaWinnerCode } from './contract-award-identity'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import type { RawCaBuyer, RawCaRow, RawCaWinner, RawContractAward, RawContractAwardTotal, RawContractAwards, RawWinnerContractAwards } from '../api/graphql/procurement-contract-award-queries'
import { COUNTRY_NAMES } from './country-names'
import { cpvKey, type DpLabel } from './direct-purchase-model'
import { toElicitatieClientUrl } from './elicitatie-client-url'
import { lastDayOf, type ProfilePeriod } from './profile-period'

/**
 * Contract awards served from procurement v3 (PROC-KB0Z step 1): the shapes a
 * buyer's band and an award's page read, and the rules that say a party.
 *
 * - The published window starts at the API's floor (`window.floor`; 1 January
 *   2021 in release 2, moving back as 2018–2020 is published: owner, 25 and 29
 *   November 2026). A record from before it exists, and the API does not
 *   publish it yet. The pages say „not published yet", never „none" or „not
 *   loaded", and never write a first year of their own.
 * - Counts only: no lei sum until the owner decides one. A record's own
 *   amount is shown; a record under identity review is shown, never summed.
 * - A party is said as the API serves it (D6; root, 24 November 2026,
 *   PROC-KR9T): only a company the API names links to its pages; a masked
 *   person, a code alone, a withheld or unidentified winner, and any kind the
 *   client does not know, are plain text — the last with nothing at all.
 */

/**
 * An answer's `disclosureKey` when the API could not read the names view: every winner is served with no code or name.
 * Not an error, and not a key: the page says the winners cannot be named now (procurement-da-api, 25 November 2026).
 */
export const CA_NAMES_UNAVAILABLE = 'unavailable'

/** The first year of the published window. */

/** How many records a page of a buyer's list holds (the API allows 50). */
export const CA_PAGE_SIZE = 20

export const CA_SORTS = ['awardDayDesc', 'awardDayAsc', 'amountDesc'] as const
export type CaSort = (typeof CA_SORTS)[number]

const SOURCE_NAME = /^[a-z][a-z0-9_]{0,63}$/u
const PORTAL_ID = /^[0-9A-Za-z_-]{1,64}$/u

/** A contract award's id (`<source>:ca:<publication id>:<contract id>`), as the API parses it; anything else is no award. */
export function isContractAwardId(id: string): boolean {
  const parts = id.split(':')
  return parts.length === 4 && SOURCE_NAME.test(parts[0]!) && parts[1] === 'ca' && PORTAL_ID.test(parts[2]!) && PORTAL_ID.test(parts[3]!)
}

/**
 * The days of a profile period, asked as they are: the API raises the start
 * to its floor (`window.floor`, the first award day its release publishes)
 * and says the floor in its answer, so the page never writes a first year of
 * its own. The counts, the list and the money all read this one window.
 */
export function caWindowOf(period: Pick<ProfilePeriod, 'from' | 'through' | 'year'>): { readonly from: string; readonly to: string } {
  return { from: `${period.from}-01`, to: period.through ? lastDayOf(period.through) : `${period.year}-12-31` }
}

/** Where an asked window stands against the floor an answer names: wholly before it, cut by it, or whole. */
export function floorCut(asked: { readonly from: string; readonly to: string }, floor: string): 'before' | 'clipped' | 'whole' {
  if (asked.to < floor) return 'before'
  return asked.from < floor ? 'clipped' : 'whole'
}

// ─────────────────────────────────────────────────────────── parties ──

/**
 * A party as the page may say it:
 * - `company`: by its name (or its code where the API gives no name); a link
 *   only as `caWinnerLinkOf` says; `fromSeap`: a buyer's name taken from SEAP,
 *   checked in no register (owner, 25 December 2026);
 * - `masked`: a masked name the API gave, with its code when given;
 * - `code`: a code the API gives with no name;
 * - `withheld`: the API names no one and gives no code;
 * - `unidentified`: SEAP gave no usable Romanian code; `partner`: one named only as a joint winner's partner, in the
 *   bidding documents (`groupPartner`);
 * - `foreign`: a foreign winner (PROC-7MDE; owner, 30 November 2026): its name as published, and its country (ISO
 *   3166-1 alpha-2); never a code, never a link.
 */
export type CaPartyShown =
  | { readonly kind: 'company'; readonly name: string | null; readonly code: string | null; readonly fromSeap?: true }
  | { readonly kind: 'masked'; readonly name: string; readonly code: string | null }
  | { readonly kind: 'code'; readonly code: string }
  | { readonly kind: 'withheld' }
  | { readonly kind: 'unidentified'; readonly partner?: true }
  | { readonly kind: 'foreign'; readonly name: string | null; readonly country: string | null }

const clean = (value: string | null | undefined): string | null => value?.trim() || null

/** A served code as the page may keep it: one with a 13-digit run could be a person's (CNP), so it is no code at all. */
const servedCode = (value: string | null | undefined): string | null => {
  const code = clean(value)
  return code !== null && /\d{13}/u.test(code) ? null : code
}

/** A winner as served. A kind the client does not know is withheld: a code or a name under it is not known to be shown. */
export function caWinnerShown(winner: Pick<RawCaWinner, 'displayKind' | 'fiscalCode' | 'name'> & Partial<Pick<RawCaWinner, 'country' | 'groupPartner'>>): CaPartyShown {
  const code = servedCode(winner.fiscalCode)
  const name = clean(winner.name)
  switch (winner.displayKind) {
    case 'company':
      return name || code ? { kind: 'company', name, code } : { kind: 'unidentified' }
    case 'person_masked':
      return name ? { kind: 'masked', name, code } : code ? { kind: 'code', code } : { kind: 'withheld' }
    case 'code_only':
      return code ? { kind: 'code', code } : { kind: 'withheld' }
    case 'unidentified':
      return { kind: 'unidentified', ...(winner.groupPartner === true ? { partner: true as const } : {}) }
    case 'foreign': {
      // Never Romania, never anything but two capitals: anything else is no country to say.
      const country = winner.country && /^[A-Z]{2}$/u.test(winner.country) && winner.country !== 'RO' ? winner.country : null
      return { kind: 'foreign', name, country }
    }
    default:
      return { kind: 'withheld' }
  }
}

/**
 * A buyer as served: an authority by its name, or its code where the API has
 * none; a person by the masked name the API gives, never one looked up by
 * code; a buyer of unknown kind by its code alone.
 */
export function caBuyerShown(buyer: Pick<RawCaBuyer, 'displayKind' | 'fiscalCode' | 'name' | 'nameSource'>): CaPartyShown & { readonly authority: boolean } {
  const code = servedCode(buyer.fiscalCode)
  const name = clean(buyer.name)
  // An authority links to its page, which takes a CUI of digits only.
  if (buyer.displayKind === 'authority') return { kind: 'company', name, code, ...(name && buyer.nameSource === 'portal' ? { fromSeap: true as const } : {}), authority: code !== null && /^\d{1,12}$/u.test(code) }
  if (buyer.displayKind === 'person_masked' && name) return { kind: 'masked', name, code, authority: false }
  return code ? { kind: 'code', code, authority: false } : { kind: 'withheld', authority: false }
}

/**
 * Where a winner's name leads (root, 25 November 2026):
 * - a company in the direct purchases' gate (`disclosed`), named, with its
 *   code: the supplier's page, as before (PROC-KR9T);
 * - a company outside it, which the API names from the firms' register: its
 *   contract-award list, as the supplier's page has nothing for it;
 * - anyone else: nowhere, plain text, with no lookup by code.
 */
export function caWinnerLinkOf(shown: CaPartyShown, disclosed: boolean | null): { readonly to: 'supplier' | 'winner'; readonly code: string } | null {
  // Named, with its code: a company served with no name is in no list the API keeps (its gate is the register's name).
  if (shown.kind !== 'company' || shown.code === null || shown.name === null) return null
  if (disclosed === true && /^\d{1,12}$/u.test(shown.code)) return { to: 'supplier', code: shown.code }
  if (disclosed === false && isCaWinnerCode(shown.code)) return { to: 'winner', code: shown.code }
  return null
}

/** A party's label, as a list or a sentence says it. */
export function caPartyLabel(shown: CaPartyShown, role: 'winner' | 'buyer' = 'winner'): string {
  switch (shown.kind) {
    case 'company': {
      if (shown.name) return shown.name
      const code = shown.code ?? ''
      return role === 'buyer' ? t`CUI ${code}` : t`CUI ${code} (denumire indisponibilă în registrul firmelor)`
    }
    case 'masked': {
      const { name, code } = shown
      return code ? t`${name} (CUI ${code})` : name
    }
    case 'code': {
      const code = shown.code
      return t`CUI ${code} (nume nepublicat)`
    }
    case 'withheld':
      return role === 'buyer' ? t`Cumpărător nepublicat` : t`Câștigător nepublicat`
    case 'unidentified':
      if (shown.partner) return t`Alt partener`
      // Owner, 30 November 2026 (via procurement-prod): most such winners are foreign firms whose own tax numbers fail
      // the Romanian check, so „no valid fiscal code" was wrong for them; „no valid Romanian CUI" is right for both.
      return t`Câștigător fără CUI românesc valid`
    case 'foreign': {
      // The name as published (owner, 30 November 2026: no masking), with „Câștigător străin · <țară>".
      const tag = foreignTag(shown.country)
      const name = shown.name
      return name ? t`${name} (${tag})` : tag
    }
  }
}

/**
 * A country's name in the page's language („Turcia", „Polonia"), from a pinned table (`country-names.ts`, generated
 * from ICU), never the runtime's own locale data: the server render and the browser must say it alike. An unknown code
 * is said as itself.
 */
export function countryName(code: string): string {
  const names = COUNTRY_NAMES[code]
  if (!names) return code
  return i18n.locale === 'en' ? names[1] : names[0]
}

/** „Câștigător străin · Turcia", or „Câștigător străin" where the API gives no country. */
function foreignTag(country: string | null): string {
  if (country === null) return t`Câștigător străin`
  const place = countryName(country)
  return t`Câștigător străin · ${place}`
}

// ──────────────────────────────────────────────────────────── records ──

export interface CaWinner {
  readonly order: number | null
  readonly shown: CaPartyShown
  /** In the direct purchases' gate (D6): true, false outside it, null when the API names no one. */
  readonly disclosed: boolean | null
}

export interface CaRecordRow {
  readonly recordId: string
  /** `ordinary` | `call_off` | `framework_agreement` | null. */
  readonly contractKind: string | null
  /** `framework_ceiling`: the most the framework may spend, not an award. */
  readonly ceiling: boolean
  /** Being checked, the contract's identity or its amount: shown, in no total. */
  readonly underReview: boolean
  /** The amount is what is being checked, not the contract. */
  readonly amountReview: boolean
  /** In the totals: a record under review and one without a published amount are not. */
  readonly counted: boolean
  readonly amountLei: number | null
  readonly nativeAmount: number | null
  readonly currency: string | null
  /** The amount is in a currency the API does not name: not lei, and not „unpublished". */
  readonly otherCurrency: boolean
  readonly flags: readonly string[]
  readonly awardDay: string | null
  readonly title: string | null
  readonly cpvCode: string | null
  readonly winnerCount: number
  readonly winners: readonly CaWinner[]
}

const amountOf = (text: string | null): number | null => {
  if (text === null || text.trim() === '') return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

/** A currency by its ISO code; the portal's own number for one (`portal:2`) says nothing to a reader. */
const currencyOf = (text: string | null): string | null => {
  const code = clean(text)?.toUpperCase() ?? null
  return code !== null && /^[A-Z]{3}$/u.test(code) ? code : null
}

/** A currency is published, but the API names it by the portal's own number (`portal:0`: none stated). */
const isOtherCurrency = (text: string | null): boolean => clean(text) !== null && currencyOf(text) === null && clean(text)!.toLowerCase() !== 'portal:0'

const winnerOf = (winner: RawCaWinner): CaWinner => ({ order: winner.order, shown: caWinnerShown(winner), disclosed: winner.disclosed })

export function caRowOf(raw: RawCaRow): CaRecordRow {
  return {
    recordId: raw.recordId,
    contractKind: raw.contractKind,
    ceiling: raw.valueKind === 'framework_ceiling',
    underReview: raw.status !== 'awarded',
    amountReview: raw.status === 'amount_review',
    counted: raw.status === 'awarded' && raw.additive,
    amountLei: amountOf(raw.amountLei),
    nativeAmount: amountOf(raw.nativeAmount),
    currency: currencyOf(raw.currency),
    otherCurrency: isOtherCurrency(raw.currency),
    flags: raw.flags,
    awardDay: raw.awardDay,
    title: clean(raw.title),
    cpvCode: clean(raw.cpvCode),
    winnerCount: raw.winnerCount,
    winners: [...raw.winners].sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)).map(winnerOf),
  }
}

/** A buyer's contract awards in a period: its counts and one page of its records, read in one snapshot. */
export interface BuyerContractAwards {
  readonly dataAsOf: string
  /** The names view was not readable for the read (`disclosureKey` `unavailable`): no winner carries a code or a name. */
  readonly winnersUnnamed: boolean
  /** The first day published (the floor). */
  readonly floor: string
  readonly recordCount: number
  readonly valuedCount: number
  readonly identityReviewCount: number
  /** The buyer's records with no award day, which no dated list or count includes. */
  readonly undatedCount: number
  readonly rows: readonly CaRecordRow[]
  readonly page: number
  readonly pageSize: number
  readonly total: number
  readonly hasMore: boolean
  /** The period holds more records than a list may reach: the page says to narrow it. */
  readonly depthLimited: boolean
}

type RawCaPair = Pick<RawContractAwards, 'summary' | 'records'> | Pick<RawWinnerContractAwards, 'summary' | 'records'>

function mapCaPair(raw: RawCaPair): BuyerContractAwards {
  const { summary, records } = raw
  return {
    dataAsOf: summary.dataAsOf,
    winnersUnnamed: summary.disclosureKey === CA_NAMES_UNAVAILABLE || records.disclosureKey === CA_NAMES_UNAVAILABLE,
    floor: summary.window.floor,
    recordCount: summary.recordCount,
    valuedCount: summary.valuedCount,
    identityReviewCount: summary.identityReviewCount,
    undatedCount: summary.undatedCount,
    rows: records.items.map(caRowOf),
    page: records.page,
    pageSize: records.pageSize,
    total: records.total,
    hasMore: records.hasMore,
    depthLimited: records.depthLimited,
  }
}

export function mapBuyerContractAwards(raw: RawContractAwards): BuyerContractAwards {
  return mapCaPair(raw)
}

/** A row of a winner's list: the award, and who awarded it. */
export interface CaWinnerRow extends CaRecordRow {
  readonly buyer: (CaPartyShown & { readonly authority: boolean }) | null
}

/** A winner code's contract awards in a window: the winner as its records show it, its counts and one page. */
export interface WinnerContractAwards extends Omit<BuyerContractAwards, 'rows'> {
  /** The day the award data is from (`YYYY-MM-DD`), or null when the API does not say it. */
  readonly awardsAsOf: string | null
  readonly winner: CaWinner
  readonly window: { readonly from: string; readonly to: string | null }
  readonly rows: readonly CaWinnerRow[]
}

export function mapWinnerContractAwards(raw: RawWinnerContractAwards): WinnerContractAwards {
  return {
    ...mapCaPair(raw),
    awardsAsOf: raw.summary.awardsAsOf ?? null,
    winner: winnerOf(raw.summary.winner),
    window: { from: raw.summary.window.from, to: raw.summary.window.to },
    rows: raw.records.items.map((item) => ({ ...caRowOf(item), buyer: item.buyer ? caBuyerShown(item.buyer) : null })),
  }
}

export interface CaLot {
  readonly order: number
  readonly number: string | null
  readonly title: string | null
  readonly cpvCode: string | null
  readonly cpvName: DpLabel | null
  /** An estimate as published: never a total, never an award. */
  readonly estimatedValue: number | null
  readonly currency: string | null
  /** SEAP publishes a currency, which the API does not name. */
  readonly otherCurrency: boolean
  readonly euFunded: boolean | null
  readonly cancelled: boolean
  readonly description?: string | null
}

export interface ContractAward extends CaRecordRow {
  /** The category's official name; null when the API gives none, or did not answer. */
  readonly cpvName: DpLabel | null
  /** The day the award data is from (`YYYY-MM-DD`), or null when the API does not say it. */
  readonly awardsAsOf: string | null
  /** The names view was not readable for the read: no winner carries a code or a name. */
  readonly winnersUnnamed: boolean
  /** `excluded` | `included` | `unknown`. */
  readonly vatBasis: string
  readonly fxSource: string | null
  /** The latest observed change in reported price, in lei; not added to the amount. */
  readonly changeLei: number | null
  readonly changeDay: string | null
  readonly publicationDay: string | null
  readonly buyer: (CaPartyShown & { readonly authority: boolean }) | null
  readonly procedureId: string | null
  readonly noticeNo: string | null
  readonly sourceUrl: string | null
  readonly lotCount: number
  /** Offers received for the whole contract, as the portal reports them; null: not known, and nothing is said. */
  readonly offersReceived: number | null
  /** A call-off, where the portal often repeats the framework agreement's number. */
  readonly offersOftenFrameworks: boolean
  readonly lots: readonly CaLot[]
  readonly description?: string | null
}

/** A portal page only: an api-pub read becomes its /pub/ page or nothing; any other address is not shown as SEAP's. */
function portalUrl(raw: string | null): string | null {
  const url = toElicitatieClientUrl(raw)
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && (parsed.hostname === 'e-licitatie.ro' || parsed.hostname.endsWith('.e-licitatie.ro')) ? parsed.toString() : null
  } catch {
    return null
  }
}

export function mapContractAward(raw: RawContractAward, cpvNames: ReadonlyMap<string, DpLabel> = new Map()): ContractAward {
  const { record } = raw
  const cpvNameOf = (code: string | null) => cpvNames.get(cpvKey(code) ?? '') ?? null
  const descriptions = new Map(raw.descriptions?.map(({ lotOrder, text }) => [lotOrder, clean(text)]))
  return {
    ...caRowOf(record),
    cpvName: cpvNameOf(record.cpvCode),
    awardsAsOf: raw.awardsAsOf ?? null,
    winnersUnnamed: raw.disclosureKey === CA_NAMES_UNAVAILABLE,
    vatBasis: record.vatBasis,
    fxSource: record.fxSource,
    changeLei: amountOf(record.changeLei),
    changeDay: record.changePublicationDay,
    publicationDay: record.publicationDay,
    buyer: record.buyer ? caBuyerShown(record.buyer) : null,
    procedureId: clean(record.procedureId),
    noticeNo: clean(record.noticeNo),
    sourceUrl: portalUrl(record.sourceUrl),
    lotCount: record.lotCount,
    offersReceived: record.offersReceived,
    offersOftenFrameworks: record.offersReceivedNote === 'often_framework_number',
    description: descriptions.get(null) ?? null,
    lots: raw.lots.map((lot) => ({
      order: lot.lotOrder,
      description: descriptions.get(lot.lotOrder) ?? null,
      number: clean(lot.lotNumber),
      title: clean(lot.title),
      cpvCode: clean(lot.cpvCode),
      cpvName: cpvNameOf(lot.cpvCode),
      estimatedValue: amountOf(lot.estimatedValue),
      currency: currencyOf(lot.currency),
      otherCurrency: isOtherCurrency(lot.currency),
      euFunded: lot.isEuFunded,
      // `cancelled` | `not_cancelled` | `unknown` | `not_expected`: only the first is a cancelled lot.
      cancelled: lot.cancelledStatus === 'cancelled',
    })),
  }
}

/** Why the amount is being checked, as the API flags it, and what the page does with it meanwhile. */
function amountReviewNote(flags: ReadonlySet<string>): string {
  if (flags.has('amount_against_estimate')) return t`Suma e în verificare: nu se potrivește cu estimarea din același anunț. O arătăm așa cum apare în SEAP, dar nu o adunăm la totaluri.`
  if (flags.has('repeated_ceiling')) return t`Suma e în verificare: același plafon pare adunat o dată pentru fiecare lot. O arătăm așa cum apare în SEAP, dar nu o adunăm la totaluri.`
  return t`Suma e în verificare. O arătăm așa cum apare în SEAP, dar nu o adunăm la totaluri.`
}

/** What a record's flags and status mean for a reader; a flag the page has no words for says nothing. */
export function caRecordNotes(record: Pick<CaRecordRow, 'flags' | 'underReview' | 'amountReview' | 'currency' | 'winnerCount'>): readonly string[] {
  const notes: string[] = []
  const flags = new Set(record.flags)
  if (record.amountReview) notes.push(amountReviewNote(flags))
  else if (record.underReview) notes.push(t`Contractul e în verificare: valoarea lui nu intră în niciun total.`)
  if (flags.has('joint_win') || record.winnerCount > 1) notes.push(t`Câștigat de o asociere: valoarea e a întregului contract; SEAP nu publică partea fiecărei firme.`)
  if (flags.has('foreign_equivalent')) {
    const currency = record.currency
    notes.push(currency ? t`Valoarea în lei e echivalată din ${currency}, moneda publicată.` : t`Valoarea în lei e echivalată din altă monedă.`)
  }
  if (flags.has('native_disagreement')) notes.push(t`Valorile publicate în SEAP pentru acest contract nu se potrivesc între ele.`)
  if (flags.has('zero')) notes.push(t`Valoarea publicată în SEAP e zero.`)
  if (flags.has('negative')) notes.push(t`Valoarea publicată în SEAP e negativă, o greșeală a sursei.`)
  return notes
}

/**
 * The value kinds a buyer's contract-award money is shown in, in this order
 * (owner, 25 November 2026): what was awarded, the price changes after award,
 * and the framework agreements' ceilings. One figure each, never added up: a
 * ceiling is the most an agreement may spend, not an award.
 */
export const CA_TOTAL_KINDS = ['awarded', 'modification_change', 'framework_ceiling'] as const
export type CaTotalKind = (typeof CA_TOTAL_KINDS)[number]

/** Text in both languages, as the API's label table serves it. */
export interface CaServedText {
  readonly ro: string
  readonly en: string
}

export interface CaTotalFigure {
  readonly valueKind: CaTotalKind
  readonly label: CaServedText
  readonly sumLei: number
  readonly recordCount: number
}

export interface BuyerContractAwardTotals {
  readonly figures: readonly CaTotalFigure[]
  /** Composed by the API from the filters it applied and its counts: shown verbatim. */
  readonly explanation: CaServedText
}

/** One figure per asked kind, in `CA_TOTAL_KINDS` order; a kind the answer lacks is left out, never said as zero. */
export function mapBuyerContractAwardTotals(raw: RawContractAwardTotal): BuyerContractAwardTotals {
  const figures: CaTotalFigure[] = []
  for (const valueKind of CA_TOTAL_KINDS) {
    const figure = raw.totals.find((entry) => entry.valueKind === valueKind)
    const sumLei = Number(figure?.sumLei)
    if (!figure || !Number.isFinite(sumLei)) continue
    const label = raw.included.valueKinds.find((entry) => entry.key === valueKind)
    figures.push({
      valueKind,
      // A label the build lacks is shown as the API would: its key, never a guessed text.
      label: { ro: label?.labelRo ?? valueKind, en: label?.labelEn ?? valueKind },
      sumLei,
      recordCount: Number(figure.recordCount) || 0,
    })
  }
  return { figures, explanation: { ro: raw.explanation.textRo, en: raw.explanation.textEn } }
}
