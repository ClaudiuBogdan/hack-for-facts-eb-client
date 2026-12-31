import { plural, t } from '@lingui/core/macro'
import { getClassificationName } from '@/lib/classifications'
import { getEconomicChapterName } from '@/lib/economic-classifications'
import type { AnalyticsFilterType } from '@/schemas/charts'
import type { Coverage } from '../hooks/use-public-institutions-page'
import { SECONDARY_REPORT } from './public-institutions-selection'

/**
 * The page's words, computed from the selection so they hold for any address:
 * the headline, its topic phrase, the chips of the filters the head does not
 * show, the ready questions. Functions only: `t` runs when called, in the
 * reader's language, never when the module loads.
 */

/** Whose money: every institution, the town halls (`is_uat`), or the town halls and county councils (the territorial executives). */
export type Who = 'all' | 'town-halls' | 'local-executives'

export function whoOf(filter: AnalyticsFilterType, perCapita: boolean): Who {
  if (filter.is_uat === true) return 'town-halls'
  // Per inhabitant the API ranks the territorial executives only, whatever the address says.
  if (perCapita || filter.is_territorial_executive === true) return 'local-executives'
  return 'all'
}

/** „Cheltuielile pe locuitor ale primăriilor și consiliilor județene”: what is measured, of whom. */
export function subjectOf({ income, perCapita, who }: { readonly income: boolean; readonly perCapita: boolean; readonly who: Who }): string {
  if (income) {
    if (perCapita) {
      if (who === 'town-halls') return t`Veniturile pe locuitor ale primăriilor`
      if (who === 'local-executives') return t`Veniturile pe locuitor ale primăriilor și consiliilor județene`
      return t`Veniturile pe locuitor ale instituțiilor publice`
    }
    if (who === 'town-halls') return t`Veniturile primăriilor`
    if (who === 'local-executives') return t`Veniturile primăriilor și consiliilor județene`
    return t`Veniturile instituțiilor publice`
  }
  if (perCapita) {
    if (who === 'town-halls') return t`Cheltuielile pe locuitor ale primăriilor`
    if (who === 'local-executives') return t`Cheltuielile pe locuitor ale primăriilor și consiliilor județene`
    return t`Cheltuielile pe locuitor ale instituțiilor publice`
  }
  if (who === 'town-halls') return t`Cheltuielile primăriilor`
  if (who === 'local-executives') return t`Cheltuielile primăriilor și consiliilor județene`
  return t`Cheltuielile instituțiilor publice`
}

export type Topic = { readonly key: 'functional_prefixes' | 'economic_prefixes'; readonly text: string }

/** A chapter's name as words in a sentence: „Învățământ” → „învățământ”, the code and any formula dropped. */
export function chapterWords(name: string): string {
  const words = name.replace(/^[\d.\s]+/, '').replace(/\s*\(.*\)\s*$/, '').trim()
  return words.charAt(0).toLocaleLowerCase('ro') + words.slice(1)
}

/** What the money is for, when the selection names exactly one chapter: the headline says it. */
export function topicOf(filter: AnalyticsFilterType): Topic | null {
  const functional = filter.functional_prefixes ?? []
  const economic = filter.economic_prefixes ?? []
  if (functional.length === 1 && economic.length === 0) {
    const name = getClassificationName(functional[0].replace(/\.$/, ''))
    return name ? { key: 'functional_prefixes', text: chapterWords(name) } : null
  }
  if (economic.length === 1 && functional.length === 0) {
    const name = getEconomicChapterName(economic[0].replace(/\.$/, ''))
    return name ? { key: 'economic_prefixes', text: chapterWords(name) } : null
  }
  return null
}

/** The headline in plain words: the bar's line, the headline's accessible name, its size. */
export function sentenceOf({ subject, topic, periodLabel }: { readonly subject: string; readonly topic: Topic | null; readonly periodLabel: string }): string {
  const about = topic ? ` ${t`pentru`} ${topic.text}` : ''
  const when = periodLabel ? `, ${t`în ${periodLabel}`}` : ''
  return `${subject}${about}${when}`
}

export type Chip = { readonly key: string; readonly text: string; readonly clear: Partial<AnalyticsFilterType> }

/** Keys the head or the headline already shows. */
const SHOWN = new Set(['account_category', 'report_period', 'normalization', 'report_type', 'currency', 'inflation_adjusted', 'exclude'])

function isSet(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

/** One chip per kind of filter the reader added beyond the head's choices and the headline's topic, each with its ✕. */
export function chipsOf(filter: AnalyticsFilterType, topic: Topic | null, perCapita: boolean): readonly Chip[] {
  const count = (value: unknown) => (Array.isArray(value) ? value.length : 1)
  const text = (key: string, n: number): string | null => {
    switch (key) {
      case 'entity_cuis':
        return plural(n, { one: 'o instituție aleasă', few: '# instituții alese', other: '# de instituții alese' })
      case 'main_creditor_cui':
        return t`un ordonator principal ales`
      case 'uat_ids':
        return plural(n, { one: 'o localitate', few: '# localități', other: '# de localități' })
      case 'county_codes':
        return plural(n, { one: 'un județ', few: '# județe', other: '# de județe' })
      case 'entity_types':
        return plural(n, { one: 'un tip de instituție', few: '# tipuri de instituții', other: '# de tipuri de instituții' })
      case 'tags':
        return plural(n, { one: 'o etichetă', few: '# etichete', other: '# de etichete' })
      case 'functional_codes':
        return plural(n, { one: 'un cod funcțional', few: '# coduri funcționale', other: '# de coduri funcționale' })
      case 'functional_prefixes':
        return plural(n, { one: 'un capitol funcțional', few: '# capitole funcționale', other: '# de capitole funcționale' })
      case 'economic_codes':
        return plural(n, { one: 'un cod economic', few: '# coduri economice', other: '# de coduri economice' })
      case 'economic_prefixes':
        return plural(n, { one: 'un titlu economic', few: '# titluri economice', other: '# de titluri economice' })
      case 'budget_sector_ids':
        return plural(n, { one: 'un sector bugetar', few: '# sectoare bugetare', other: '# de sectoare bugetare' })
      case 'funding_source_ids':
        return plural(n, { one: 'o sursă de finanțare', few: '# surse de finanțare', other: '# de surse de finanțare' })
      case 'is_uat':
        return filter.is_uat ? t`doar primăriile` : t`fără primării`
      case 'is_territorial_executive':
        return filter.is_territorial_executive ? t`doar primăriile și consiliile județene` : t`fără primării și consilii județene`
      case 'aggregate_min_amount':
        return t`o sumă minimă`
      case 'aggregate_max_amount':
        return t`o sumă maximă`
      case 'min_population':
        return t`o populație minimă`
      case 'max_population':
        return t`o populație maximă`
      default:
        return null
    }
  }
  const chips: Chip[] = []
  for (const [key, value] of Object.entries(filter)) {
    if (SHOWN.has(key) || key === topic?.key || !isSet(value)) continue
    // Per inhabitant the territorial executives are the scope whatever the address says: the headline says it.
    if (key === 'is_territorial_executive' && perCapita) continue
    const words = text(key, count(value))
    if (words) chips.push({ key, text: words, clear: { [key]: undefined } as Partial<AnalyticsFilterType> })
  }
  const excluded = Object.values(filter.exclude ?? {}).filter(isSet).length
  if (excluded > 0) chips.push({ key: 'exclude', text: plural(excluded, { one: 'o excludere', few: '# excluderi', other: '# de excluderi' }), clear: { exclude: undefined } })
  return chips
}

export type Question = { readonly group: string; readonly text: string; readonly filter: Partial<AnalyticsFilterType> }

/** Ready questions: each a whole selection, asked about the year and the reports the page is on. */
export function readyQuestions(): readonly Question[] {
  const who = t`Cine`
  const perPerson = t`Pe locuitor`
  const what = t`Pe ce`
  return [
    { group: who, text: t`Instituțiile cu cele mai mari cheltuieli`, filter: {} },
    { group: who, text: t`Instituțiile cu cele mai mari venituri`, filter: { account_category: 'vn' } },
    { group: who, text: t`Primăriile și consiliile județene, după cheltuieli`, filter: { is_territorial_executive: true } },
    { group: perPerson, text: t`Unde se cheltuie cel mai mult pe locuitor`, filter: { normalization: 'per_capita' } },
    { group: perPerson, text: t`Unde sunt cele mai mari venituri pe locuitor`, filter: { account_category: 'vn', normalization: 'per_capita' } },
    { group: what, text: t`Cine cheltuie cel mai mult pe învățământ`, filter: { functional_prefixes: ['65'] } },
    { group: what, text: t`Cine cheltuie cel mai mult pe sănătate`, filter: { functional_prefixes: ['66'] } },
    { group: what, text: t`Cine cheltuie cel mai mult pe asistență socială`, filter: { functional_prefixes: ['68'] } },
    { group: what, text: t`Cine cheltuie cel mai mult pe transporturi`, filter: { functional_prefixes: ['84'] } },
    { group: what, text: t`Cele mai mari cheltuieli de personal`, filter: { economic_prefixes: ['10'] } },
  ]
}

// ─────────────────────────────────────────────── what the figures cover ──

/** How the amounts are measured: none of these chooses institutions or a part of their budgets. `reporting_years` is an older address's key, which no request sends. */
const MEASURED_BY: ReadonlySet<string> = new Set(['account_category', 'report_period', 'reporting_years', 'normalization', 'report_type', 'currency', 'inflation_adjusted', 'show_period_growth'])

/**
 * Whether the amounts are the whole expenses of every institution: added up, they can count twice the money one public
 * budget passes to another (once when it is sent, again when it is spent), and the page says so beside the total. Not
 * income, where the page tells no transfers apart (`withTransfers`); not an amount per inhabitant or a share of GDP;
 * not the secondary officers' reports, which leave the principal ones' own spending out. Any filter that chooses
 * institutions or a part of their budgets makes it another sum (one institution, a place, a category, the transfers
 * left out), and so does a key this list does not know: the sentence is said only where it is known to hold.
 */
export function addsEveryInstitution(filter: AnalyticsFilterType): boolean {
  if (filter.account_category === 'vn' || (filter.normalization ?? 'total') !== 'total' || filter.report_type === SECONDARY_REPORT) return false
  return Object.entries(filter).every(([key, value]) => {
    if (MEASURED_BY.has(key) || !isSet(value)) return true
    if (key === 'exclude_transfers') return value !== true
    return key === 'exclude' && typeof value === 'object' && Object.values(value as object).every((excluded) => !isSet(excluded))
  })
}

/**
 * Beside a total of every institution (`addsEveryInstitution`): what it can count twice ("can": of 100 sent, the other
 * budget may have spent 60). The page then names where spending without transfers is, and no more: the two totals are
 * never set against each other (their sources differ).
 */
export function transfersTwiceText(): string {
  return t`În acest total, banii trecuți de la un buget public la altul se pot număra de două ori: când sunt trimiși și când sunt cheltuiți.`
}

/** The population an amount per inhabitant is divided by here, in the map's words; the national budget's page divides by residents. */
export function perInhabitantBaseText(): string {
  return t`Pe locuitor: suma împărțită la populația după domiciliu la 1 ianuarie.`
}

/** Why a year is not compared: „anul 2026 e în curs”, or, once it is over, „datele pentru 2026 nu sunt încă complete”. */
export function partialYearText({ year, ended }: { readonly year: number; readonly ended: boolean }): string {
  return ended ? t`datele pentru ${year} nu sunt încă complete` : t`anul ${year} e în curs`
}

/** „date pentru tot anul 2025”, „date până în octombrie 2026”: how far the selected year's reports reach; null when that is not known. */
export function coverageText(coverage: Coverage | null, locale: string): string | null {
  if (coverage?.status === 'complete') return t`date pentru tot anul ${coverage.year}`
  if (coverage?.status !== 'partial') return null
  if (!coverage.lastMonth) return partialYearText(coverage)
  const [year, month] = coverage.lastMonth.split('-').map(Number)
  const monthName = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)))
  return t`date până în ${monthName} ${year}`
}
