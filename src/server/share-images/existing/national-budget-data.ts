import { fetchExecutionGrid, fetchNationalCatalog } from '@/features/national-budget/analytics/api/national-budget-api'
import { cellsOf } from '@/features/national-budget/analytics/lib/analytics-data'
import { absDecimal, canonicalDecimal, isNegative } from '@/features/national-budget/analytics/lib/exact'
import { SAFE_SPENDING_ITEM, SPENDING_PARTS, TOTAL_ITEMS, availableHomeSeriesItems, defaultYear, viewOfYear, type YearView } from '@/features/national-budget/home/lib/home-data'
import { perResident, populationOf } from '@/features/national-budget/home/lib/per-resident'
import { compareDecimal } from '@/lib/exact-decimal'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { BudgetNationalCatalog } from '@/schemas/national-budget-api'

export const NATIONAL_BUDGET_SHARE_IMAGE_DEADLINE_MS = 4_000

const logger = createLogger('national-budget-share-image')

export type ShareLang = 'ro' | 'en'

const NUMBER_LOCALE: Readonly<Record<ShareLang, string>> = { ro: 'ro-RO', en: 'en-GB' }

/** The spending lines in a reader's words: the page's own names (`partName`), in both languages. */
export const SPENDING_PART_LABELS: Readonly<Record<string, Readonly<Record<ShareLang, string>>>> = {
  'mfin.bgc.expenditure.social_assistance': { ro: 'Asistență socială', en: 'Social assistance' },
  'mfin.bgc.expenditure.personnel': { ro: 'Cheltuieli de personal', en: 'Staff costs' },
  'mfin.bgc.expenditure.goods_services': { ro: 'Bunuri și servicii', en: 'Goods and services' },
  'mfin.bgc.expenditure.nonfinancial_assets': { ro: 'Active nefinanciare', en: 'Non-financial assets' },
  'mfin.bgc.expenditure.interest': { ro: 'Dobânzi la datorie', en: 'Interest on debt' },
  'mfin.bgc.expenditure.external_grant_projects': { ro: 'Proiecte cu fonduri UE', en: 'EU-funded projects' },
  'mfin.bgc.expenditure.eu_2014_2020_projects': { ro: 'Proiecte UE, cadrul 2014–2020', en: 'EU projects, 2014–2020 framework' },
  'mfin.bgc.expenditure.eu_2014_2020_modernisation_projects': {
    ro: 'Proiecte UE 2014–2020 și Fondul de modernizare',
    en: 'EU 2014–2020 projects and the Modernisation Fund',
  },
  'mfin.bgc.expenditure.pnrr_grant_projects': { ro: 'Proiecte PNRR – granturi', en: 'PNRR projects – grants' },
  'mfin.bgc.expenditure.pnrr_loan_projects': { ro: 'Proiecte PNRR – împrumuturi', en: 'PNRR projects – loans' },
  [SAFE_SPENDING_ITEM]: { ro: 'Programul SAFE', en: 'SAFE programme' },
  'mfin.bgc.expenditure.other_transfers': { ro: 'Alte transferuri', en: 'Other transfers' },
  'mfin.bgc.expenditure.subsidies': { ro: 'Subvenții', en: 'Subsidies' },
}

/** A line's name; one the map lacks reads as its key, like the page's `partName`. */
function partLabel(itemId: string, lang: ShareLang): string {
  return SPENDING_PART_LABELS[itemId]?.[lang] ?? itemId.replace(/^mfin\.bgc\.expenditure\./u, '').replace(/_/gu, ' ')
}

const WORDS = {
  ro: {
    brand: 'Transparenta.eu · Bugetul național',
    headline: 'Partea ta din cheltuielile statului',
    perResident: 'pe locuitor',
    borrowed: (lei: string) => `pe locuitor, din care ${lei} deficit bugetar (cash)`,
    unavailable: 'Date indisponibile momentan',
  },
  en: {
    brand: 'Transparenta.eu · National budget',
    headline: 'Your share of public spending',
    perResident: 'per resident',
    borrowed: (lei: string) => `per resident, of which ${lei} cash budget deficit`,
    unavailable: 'Data unavailable right now',
  },
} as const

/** The year's figures as the bulletins print them, for the year the card shows. */
export type NationalBudgetShareFacts = {
  /** The execution lane's snapshot the figures were read under. */
  readonly snapshot: string
  readonly view: YearView
  readonly spending: string | null
  /** The bulletin's own balance line: negative for a deficit. */
  readonly balance: string | null
  readonly parts: readonly { readonly itemId: string; readonly exact: string }[]
}

export type NationalBudgetShareImageViewModel = {
  readonly brand: string
  readonly period: string
  readonly headline: string
  readonly figure: string
  readonly note: string
  readonly lines: readonly { readonly label: string; readonly value: string }[]
}

/** The card's language: English when asked for, Romanian otherwise. */
export function shareLangOf(value: string | null): ShareLang {
  return value === 'en' ? 'en' : 'ro'
}

/** The asked year (`an`) as the page's route reads it: a whole number in a plausible range, else none. */
export function askedYearOf(value: string | null): number | undefined {
  const year = value === null || value.trim() === '' ? Number.NaN : Number(value)
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined
}

// ──────────────────────────────────────────────────────────────── the reads ──

const LINE_ITEMS: readonly string[] = [TOTAL_ITEMS.spending, TOTAL_ITEMS.balance, ...SPENDING_PARTS]

/** One year's lines, with the page's input: the year's basis and period, the year and the same window a year earlier. */
async function readYearLines(view: YearView, catalog: BudgetNationalCatalog, signal: AbortSignal | undefined): Promise<NationalBudgetShareFacts> {
  const snapshot = catalog.snapshots.execution
  const itemIds = availableHomeSeriesItems(catalog, LINE_ITEMS)
  const grid = await fetchExecutionGrid({ itemIds, basis: view.basis, period: { type: view.type, dates: [view.previous, view.label] } }, snapshot, signal)
  const exactOf = (itemId: string): string | null => {
    const result = grid.results.find((entry) => entry.item.itemId === itemId)
    // Amounts in lei only: a figure in another unit is no amount to divide by residents.
    if (!result || result.unit !== 'RON') return null
    return cellsOf(result).get(view.label)?.exact ?? null
  }
  return {
    snapshot,
    view,
    spending: exactOf(TOTAL_ITEMS.spending),
    balance: exactOf(TOTAL_ITEMS.balance),
    parts: SPENDING_PARTS.flatMap((itemId) => {
      const exact = exactOf(itemId)
      return exact === null ? [] : [{ itemId, exact }]
    }),
  }
}

/**
 * The figures of the year the page would show for `asked`, or null when a
 * read fails or passes the deadline. The year is one the page offers
 * (`viewOfYear`: anything else is the default year); a full year the
 * bulletins don't finish opens the default year instead, as on the page.
 */
export async function readNationalBudgetShareFacts(
  asked: number | undefined,
  deadlineMs = NATIONAL_BUDGET_SHARE_IMAGE_DEADLINE_MS,
  parent?: AbortSignal,
): Promise<NationalBudgetShareFacts | null> {
  const signal = withDeadline(parent, deadlineMs)
  try {
    const catalog = await fetchNationalCatalog(signal)
    // As on the page: a year without its population opens the default year.
    const offered = viewOfYear(catalog, asked)
    const view = populationOf(offered.year) === null ? viewOfYear(catalog, undefined) : offered
    const facts = await readYearLines(view, catalog, signal)
    if (facts.spending === null && !view.partial && view.year !== defaultYear(catalog)) {
      return await readYearLines(viewOfYear(catalog, undefined), catalog, signal)
    }
    return facts
  } catch (error) {
    logger.warn('National budget share image read failed', {
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

// ──────────────────────────────────────────────────────────────── the card ──

/** Whole lei in the card's notation: „42.468 lei", „42,468 lei". */
function leiText(lei: number, lang: ShareLang): string {
  return `${new Intl.NumberFormat(NUMBER_LOCALE[lang], { maximumFractionDigits: 0 }).format(lei)}\u00a0lei`
}

function monthWord(month: number, lang: ShareLang): string {
  return new Intl.DateTimeFormat(NUMBER_LOCALE[lang], { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, month - 1, 1)))
}

/** „2025", or the year in progress from 1 January: „ianuarie–septembrie 2026", „January–September 2026". */
export function sharePeriodText(view: Pick<YearView, 'year' | 'partial' | 'month'>, lang: ShareLang): string {
  if (!view.partial) return String(view.year)
  const last = Number(view.month.slice(5))
  if (!Number.isInteger(last) || last < 1 || last > 12) return String(view.year)
  return last === 1 ? `${monthWord(1, lang)} ${view.year}` : `${monthWord(1, lang)}–${monthWord(last, lang)} ${view.year}`
}

/** A per-resident amount in whole lei, as the page rounds it; null without one. */
function wholeLeiPerResident(exact: string | null, year: number): number | null {
  const lei = perResident(exact, year)
  return lei === null || !Number.isFinite(lei) ? null : Math.round(lei)
}

const UNAVAILABLE = '—'

export function buildNationalBudgetShareImageViewModel(
  facts: NationalBudgetShareFacts | null,
  lang: ShareLang,
): NationalBudgetShareImageViewModel {
  const words = WORDS[lang]
  const share = facts ? wholeLeiPerResident(facts.spending, facts.view.year) : null

  if (!facts || share === null) {
    return { brand: words.brand, period: '', headline: words.headline, figure: UNAVAILABLE, note: words.unavailable, lines: [] }
  }

  const { view, balance, parts } = facts
  const borrowed = balance !== null && isNegative(balance) ? wholeLeiPerResident(absDecimal(balance), view.year) : null
  const lines = [...parts]
    .sort((a, b) => compareDecimal(canonicalDecimal(b.exact), canonicalDecimal(a.exact)))
    .flatMap((part) => {
      const lei = wholeLeiPerResident(part.exact, view.year)
      return lei === null ? [] : [{ label: partLabel(part.itemId, lang), value: leiText(lei, lang) }]
    })
    .slice(0, 3)

  return {
    brand: words.brand,
    period: sharePeriodText(view, lang),
    headline: words.headline,
    figure: leiText(share, lang),
    note: borrowed !== null && borrowed > 0 ? words.borrowed(leiText(borrowed, lang)) : words.perResident,
    lines,
  }
}

export async function loadNationalBudgetCard({ params, locale, signal }: {
  readonly params: { readonly year: number | undefined }; readonly locale: ShareLang; readonly signal: AbortSignal
}, readFacts?: (year: number | undefined) => Promise<NationalBudgetShareFacts | null>) {
  const facts = await (readFacts ? readFacts(params.year) : readNationalBudgetShareFacts(params.year, undefined, signal))
  if (!facts) return null
  const data = buildNationalBudgetShareImageViewModel(facts, locale)
  return data.figure === UNAVAILABLE ? null : data
}
