import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { SEAP_WHOLE_YEAR } from './direct-years'

/**
 * The front door's read model: what `/procurement` may say about public
 * procurement in one calendar year, as pure data. Every figure keeps the
 * population it was counted over, so a sentence can say what it sums and a
 * component never has to guess.
 *
 * Semantics the page must not lose (`docs/design/procurement/design.md` §12.1):
 * - SEAP money is the AWARDED value, never payments.
 * - Contract awards and direct acquisitions are separate populations: side by
 *   side, never summed, never one a share of the other.
 * - Framework agreements carry a ceiling, not a purchase: counted, never priced.
 * - A contract award's money covers only the awards with an accepted value,
 *   and until the framework-role build is served it still counts some
 *   framework ceilings as awards — the page marks it provisional.
 * - Consortium money belongs to no single firm: no firm's total holds it.
 * - A count the gate withheld is null: unknown, never 0.
 */

export type HomeGrain = 'contract' | 'direct'

export interface PopulationFigures {
  /** Records in the year; null when the gate withheld the count. */
  readonly count: number | null
  /** Records with an accepted, comparable value. */
  readonly valued: number | null
  /** Σ accepted awarded value, lei; null when the spend gate abstains. */
  readonly value: number | null
  /** Distinct buyers (CUIs) with at least one record. */
  readonly buyers: number | null
  /** Distinct suppliers (CUIs) with at least one record. */
  readonly suppliers: number | null
}

export interface RankedRow {
  /** The dimension key: a CUI, a procedure type, a county code. */
  readonly key: string
  readonly label: string
  readonly count: number
  readonly value: number | null
  /** Share of the scope on the basis the server ranked by. */
  readonly share: number | null
  /** D6 on a supplier row (`company` names it); absent elsewhere. */
  readonly displayKind?: string | null
  /** DA-009: a direct-purchase supplier's name as the API served it on its bucket; a row links only to a company it names (PROC-KR9T). */
  readonly displayName?: string | null
}

export interface Ranking {
  /** What the server actually ranked by — value only where the spend gate allowed it. */
  readonly rankedBy: 'value' | 'count'
  readonly rows: readonly RankedRow[]
}

export interface YearPoint {
  readonly year: number
  readonly value: number | null
  readonly count: number | null
}

export interface MonthPoint {
  /** `YYYY-MM`. */
  readonly month: string
  readonly count: number
}

export interface CountyFigure {
  /** The county code (`CJ`, `B`). */
  readonly code: string
  /** Null when the API published no money for the county: unknown, never 0. */
  readonly value: number | null
  readonly count: number
}

export interface NationalRead {
  /** The year the page describes: the last one whole in SEAP's data. */
  readonly year: number
  readonly contract: PopulationFigures
  /** Framework agreements signed in the year: counted only (a ceiling is not a purchase). */
  readonly frameworks: number | null
  readonly direct: PopulationFigures
  readonly buyers: Readonly<Record<HomeGrain, Ranking>>
  /** Direct-acquisition sellers by value (contract money of a firm leaves out its consortia). */
  /** Null while D6 is enforced and the release is off: the API refuses direct purchases' supplier rankings (said, never blank). */
  readonly directSellers: Ranking | null
  /** The served share of the contract awards' buyers past the ranking (the API's `other` bucket); null when it served none. */
  readonly contractBuyersRest: number | null
  readonly counties: Readonly<Record<HomeGrain, readonly CountyFigure[]>>
  /** Direct acquisitions per year, from the first comparable year. */
  readonly directYears: readonly YearPoint[]
  /** The newest month each population is complete enough to read. */
  readonly cutoff: Readonly<Record<HomeGrain, string | null>>
}

export interface HomeParty {
  readonly cui: string | null
  readonly name: string
  /** D6: a direct acquisition's supplier the API does not name — no CUI, no name; the page says „Persoană fizică". */
  readonly withheld?: true
}

export interface RecentRecord {
  readonly id: string
  readonly grain: HomeGrain
  readonly date: string | null
  readonly title: string | null
  /** The record's CPV code: names it by what it bought when SEAP left the title empty. */
  readonly cpvCode: string | null
  readonly buyer: HomeParty
  /** Every winner named on the award; more than one is a consortium. */
  readonly winners: readonly HomeParty[]
  readonly value: number
}

// ─────────────────────────────────────────────────────────── the year ──

/** The year the page describes: the last one whole in SEAP's data, not in the calendar. */
export function homeYear(): number {
  return SEAP_WHOLE_YEAR
}

export { DIRECT_COMPARABLE_FROM, holdsOldPortal } from './direct-years'

/** The month now running in Romania, `YYYY-MM`. */
function runningMonth(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest' }).format(now).slice(0, 7)
}

/**
 * The newest month with enough data to read: the last finished month holding
 * at least half the records of a typical month of the described year. SEAP's
 * feed stops in steps, so its newest months thin out before they end — shown
 * as they are, they would read as a collapse. A month still running never
 * counts, however full: its days so far would be compared with a whole month.
 * Nor does the December after the described year: it would make its own year
 * whole, which only `SEAP_WHOLE_YEAR` says. The pages say the rule
 * (`cutoffRuleText`); the API's sitemap keeps the same one.
 */
export function cutoffMonth(points: readonly MonthPoint[], year: number, now: Date = new Date()): string | null {
  const typical = points
    .filter((point) => point.month.startsWith(`${year}-`))
    .map((point) => point.count)
    .sort((a, b) => a - b)
  const median = typical[Math.floor(typical.length / 2)]
  if (median === undefined || median <= 0) return null
  const running = runningMonth(now)
  const full = points
    .filter((point) => point.month < running && point.month !== `${year + 1}-12` && point.count >= median / 2)
    .map((point) => point.month)
    .sort()
  return full[full.length - 1] ?? null
}

/** The first and last years of a rising series worth a sentence, or null. */
export function seriesSpan(points: readonly YearPoint[], from: number, to: number): { readonly first: YearPoint; readonly last: YearPoint } | null {
  const full = points.filter((point) => point.year >= from && point.year <= to && point.value !== null)
  const first = full[0]
  const last = full[full.length - 1]
  return first && last && first.year < last.year ? { first, last } : null
}

// ─────────────────────────────────────────────────────── the counties ──

export interface CountyRate {
  readonly code: string
  readonly value: number
}

/**
 * A county figure over its residents. `per` scales it (1 for lei per
 * resident, 100,000 for contracts per 100k). A county with no measure or no
 * population is left out — hatched on the map, never a zero. `national` is
 * the counties' own ratio (their sum over their population), never a mean of
 * rates; the page's national figure is the country's (all records over the
 * national population), which the caller computes.
 */
export function perResidents(
  counties: readonly CountyFigure[],
  population: ReadonlyMap<string, number>,
  measure: (county: CountyFigure) => number | null,
  per = 1,
): { readonly values: readonly CountyRate[]; readonly national: number | null } {
  const values: CountyRate[] = []
  let sum = 0
  let people = 0
  for (const county of counties) {
    const residents = population.get(county.code)
    const amount = measure(county)
    if (!residents || amount === null) continue
    values.push({ code: county.code, value: (amount / residents) * per })
    sum += amount
    people += residents
  }
  return { values, national: people > 0 ? (sum / people) * per : null }
}

/**
 * The year in progress, counted only through the source's cutoff month: the
 * months after it are the feed thinning out, and a column that summed them
 * would say more than „until May". A year whose cutoff falls before it keeps
 * no column at all.
 */
export function truncatePartYear(
  years: readonly YearPoint[],
  months: readonly { readonly month: string; readonly value: number | null; readonly count: number | null }[],
  partYear: number,
  cutoff: string | null,
): readonly YearPoint[] {
  const prefix = `${partYear}-`
  if (!years.some((point) => point.year === partYear)) return years
  if (!cutoff || !cutoff.startsWith(prefix)) return years.filter((point) => point.year !== partYear)
  const kept = months.filter((point) => point.month.startsWith(prefix) && point.month <= cutoff)
  const value = kept.some((point) => point.value !== null) ? kept.reduce((sum, point) => sum + (point.value ?? 0), 0) : null
  const count = kept.some((point) => point.count !== null) ? kept.reduce((sum, point) => sum + (point.count ?? 0), 0) : null
  return years.map((point) => (point.year === partYear ? { year: partYear, value, count } : point))
}

// ───────────────────────────────────────────────────────── the labels ──

/** SEAP spells procedure types without diacritics; the page names them properly. */
const PROCEDURE_LABELS: Readonly<Record<string, MessageDescriptor>> = {
  'licitatie deschisa': msg`Licitație deschisă`,
  'licitatie deschisa accelerata': msg`Licitație deschisă accelerată`,
  'licitatie restransa': msg`Licitație restrânsă`,
  'licitatie restransa accelerata': msg`Licitație restrânsă accelerată`,
  'procedura simplificata': msg`Procedură simplificată`,
  'procedura simplificata proprie': msg`Procedură simplificată proprie`,
  'negociere fara publicare prealabila': msg`Negociere fără anunț prealabil`,
  'negociere cu publicare prealabila': msg`Negociere cu anunț prealabil`,
  'procedura competitiva cu negociere': msg`Procedură competitivă cu negociere`,
  'norme proprii (anexa 2)': msg`Norme proprii (servicii din anexa 2)`,
  'cerere de oferta': msg`Cerere de ofertă`,
  'dialog competitiv': msg`Dialog competitiv`,
  'parteneriat pentru inovare': msg`Parteneriat pentru inovare`,
  'concurs de solutii': msg`Concurs de soluții`,
}

export function procedureLabel(key: string): MessageDescriptor | null {
  return PROCEDURE_LABELS[key.trim().toLowerCase()] ?? null
}

/** Awarded without a public call for competition: a fact about the route, not a finding. */
export function isUnpublishedProcedure(key: string): boolean {
  return key.trim().toLowerCase() === 'negociere fara publicare prealabila'
}

const LETTERS = /[A-Za-zĂÂÎȘŞȚŢăâîșşțţ]/g
const UPPER = /[A-ZĂÂÎȘŞȚŢ]/g
const KEEP_UPPER = new Set(['SA', 'SRL', 'S.A.', 'S.R.L.', 'SCS', 'SNC', 'RA', 'CN', 'SN', 'CNAIR', 'CNIR', 'ANAF', 'ADR', 'ISU', 'IT', 'SC', 'CFR'])
const KEEP_LOWER = new Set(['de', 'si', 'și', 'pentru', 'al', 'a', 'din', 'la', 'cu', 'in', 'în'])

function shouted(text: string): boolean {
  const letters = text.match(LETTERS)?.length ?? 0
  const upper = text.match(UPPER)?.length ?? 0
  return letters >= 4 && upper / letters >= 0.8
}

/** Registry names arrive in capitals; set them the way a reader writes them, legal forms kept. */
export function tidyName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ')
  if (!shouted(trimmed)) return trimmed
  const words = trimmed.toLocaleLowerCase('ro-RO').split(/(\s+|-|\()/)
  return words
    .map((word, index) => {
      const upper = word.toLocaleUpperCase('ro-RO')
      // Initials with their dots („C.N.I.", „I.S.P.C.F.") stay initials.
      if (KEEP_UPPER.has(upper) || /^(?:\p{L}\.){2,}\p{L}?$/u.test(upper)) return upper
      if (index > 0 && KEEP_LOWER.has(word)) return word
      // The first letter, past an opening quote („ECONEAMT”).
      return word.replace(/^[„“”"'«]*\p{L}/u, (start) => start.toLocaleUpperCase('ro-RO'))
    })
    .join('')
}

/** Acronyms a procurement title carries; any other word in capitals is a word shouted. */
const TITLE_ACRONYMS = new Set([
  'IT', 'PC', 'TV', 'LED', 'LCD', 'USB', 'SSD', 'HDD', 'RAM', 'CPU', 'GPS', 'PVC', 'UPS', 'DJI', 'HDMI', 'LAN', 'GSM', 'SIM', 'NFC', 'RFID', 'CD', 'DVD', 'DSLR',
  'PNRR', 'CPV', 'DCI', 'ATB', 'OUG', 'HG', 'UE', 'EU', 'ISU', 'PSI', 'SSM', 'CFR', 'ADR', 'GPL', 'SRL', 'SA', 'RA', 'BNR', 'CNAS', 'ANAF', 'TVA', 'ID', 'IP', 'CHE',
  'RCA', 'CASCO', 'ITP', 'DDD', 'ISCIR', 'HACCP', 'GDPR', 'DALI', 'DTAC',
])
/** A model or a series numbered in Roman numerals („MODEL II") keeps them. */
const ROMAN = /^[IVX]{1,4}$/u
/** One-letter Romanian words („REPARATII A AUTOVEHICULELOR", „O ZI"): any other single letter is a label. */
const LETTER_WORDS = new Set(['A', 'O', 'E', 'Ă', 'Î'])
/** Words a letter labels („CORP A", „LOT A"): the letter after them stays a label. */
const LABELLED = new Set(['LOT', 'LOTUL', 'CORP', 'CORPUL', 'BLOC', 'BLOCUL', 'SCARA', 'TIP', 'TIPUL', 'CLASA', 'CATEGORIA', 'ZONA', 'ANEXA', 'VARIANTA'])

/** Words a place's name follows („MUNICIPIUL SIBIU", „STATIUNEA PALTINIS"), in comma-below spelling: the name keeps its capital. */
const PLACE_BEFORE = new Set(['MUNICIPIUL', 'MUNICIPIULUI', 'ORASUL', 'ORAȘUL', 'ORASULUI', 'ORAȘULUI', 'COMUNA', 'COMUNEI', 'JUDETUL', 'JUDEȚUL', 'JUDETULUI', 'JUDEȚULUI', 'STATIUNEA', 'STAȚIUNEA', 'STATIUNII', 'STAȚIUNII', 'SATUL', 'SATULUI', 'SECTORUL', 'SECTORULUI'])
/** Words that follow a place word without naming a place („COMUNEI SI", „SECTORUL DE APA"). */
const NOT_A_PLACE = new Set(['de', 'si', 'și', 'pentru', 'al', 'a', 'din', 'la', 'cu', 'in', 'în', 'pe', 'privind', 'nr', 'prin', 'sau'])

/** Cedilla letters (ş, ţ) as comma-below ones (ș, ț): SEAP writes both. */
const commaBelow = (text: string) => text.replace(/Ş/gu, 'Ș').replace(/Ţ/gu, 'Ț').replace(/ş/gu, 'ș').replace(/ţ/gu, 'ț')

function titleWord(word: string, before: string | undefined, beforeThat: string | undefined): string {
  const letters = word.replace(/[^\p{L}]/gu, '')
  const upper = letters.toLocaleUpperCase('ro-RO')
  const previous = commaBelow((before ?? '').replace(/[^\p{L}]/gu, '').toLocaleUpperCase('ro-RO'))
  const twoBack = (beforeThat ?? '').replace(/[^\p{L}]/gu, '').toLocaleUpperCase('ro-RO')
  // A single letter is a label after the word it labels („CORP A"), or after that word's number („LOT 2 A") — „ETAPA 2 A PROIECTULUI" keeps its „a".
  const label = letters.length === 1 && (!LETTER_WORDS.has(upper) || LABELLED.has(previous) || (/^\d+$/u.test(before ?? '') && LABELLED.has(twoBack)))
  if (letters.length === 0 || label || /\d/u.test(word) || ROMAN.test(letters) || TITLE_ACRONYMS.has(upper)) return word
  const lower = word.toLocaleLowerCase('ro-RO')
  // A place's name follows its place word directly: not past a comma, not a bracket, not a preposition.
  const place = PLACE_BEFORE.has(previous) && !/\p{P}$/u.test(before ?? '') && !/^\p{P}/u.test(word) && !NOT_A_PLACE.has(letters.toLocaleLowerCase('ro-RO'))
  if (!place) return lower
  const at = lower.search(/\p{L}/u)
  return lower.slice(0, at) + lower.charAt(at).toLocaleUpperCase('ro-RO') + lower.slice(at + 1)
}

/** The first letter raised, past quotes and spaces before it — not a title that opens with a number („2 buc."), nor a word that capitalises its second („iPad"). */
function raised(text: string): string {
  const at = text.search(/[^\p{P}\p{Z}]/u)
  if (at < 0 || !/\p{L}/u.test(text.charAt(at)) || /^\p{Ll}\p{Lu}/u.test(text.slice(at))) return text
  return text.slice(0, at) + text.charAt(at).toLocaleUpperCase('ro-RO') + text.slice(at + 1)
}

const OPENING_QUOTE = /^[„“"«]\s*/u
const CLOSING_QUOTE = /\s*[”“"»]$/u
const QUOTE = /[„“”"«»]/u

/**
 * A title SEAP wraps in one pair of quotes („…”) reads without them; so does
 * one whose opening quote never closes. A title of two quoted parts („A” și
 * „B”) keeps them: its first and last quote are not a pair.
 */
function unquoted(title: string): string {
  if (!OPENING_QUOTE.test(title)) return title
  const inner = title.replace(OPENING_QUOTE, '')
  const core = CLOSING_QUOTE.test(inner) ? inner.replace(CLOSING_QUOTE, '') : inner
  return QUOTE.test(core) ? title : core
}

/** Abbreviations a title may end on: their full stop stays. */
const ABBREVIATIONS = new Set(['etc', 'buc', 'str', 'inc', 'ltd', 'jud', 'mun', 'com', 'art', 'alin', 'pct', 'lit', 'nr', 'sf', 'sos', 'bd', 'bld', 'cca', 'aprox'])

/** A full stop after a word ends a sentence, not a title („…DITRAU-GRINTIES."); an abbreviation's („S.A.", „etc.") stays. */
function withoutFullStop(title: string): string {
  if (!title.endsWith('.')) return title
  // The letters the title ends on — „GRINTIES" in „DITRAU-GRINTIES", „A" in „S.A".
  const tail = title.slice(title.lastIndexOf(' ') + 1, -1).match(/\p{L}+$/u)?.[0] ?? ''
  return tail.length >= 3 && !ABBREVIATIONS.has(tail.toLocaleLowerCase('ro-RO')) ? title.slice(0, -1) : title
}

/**
 * A title set in capitals reads in sentence case (DESIGN.md log, 2026-09-25):
 * every word lower case but a known acronym (IT, PNRR), a word with a digit
 * („10MM", „H2970"), a Roman numeral and a letter used as a label („CORP B")
 * — each part of a dotted word read on its own („ECHIPAMENTE.IT" →
 * „Echipamente.IT"). Anything else stays as SEAP wrote it, its first letter
 * raised. Quotes around the whole title are dropped.
 */
export function tidyTitle(title: string | null): string | null {
  if (!title) return null
  const trimmed = withoutFullStop(unquoted(title.trim().replace(/\s+/g, ' ')))
  if (trimmed === '') return null
  if (!shouted(trimmed)) return raised(trimmed)
  const words = trimmed.split(' ')
  return raised(words.map((word, index) => word.split('.').map((part) => titleWord(part, words[index - 1], words[index - 2])).join('.')).join(' '))
}
