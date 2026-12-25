import { fetchExecutionGrid, fetchNationalCatalog } from '@/features/national-budget/analytics/api/national-budget-api'
import { cellsOf } from '@/features/national-budget/analytics/lib/analytics-data'
import { plotOf } from '@/features/national-budget/analytics/lib/exact'
import { hundredOf } from '@/features/national-budget/home/hooks/use-person-data'
import { REVENUE_PARTS, SPENDING_PARTS, TOTAL_ITEMS, availableHomeSeriesItems, defaultYear, viewOfYear, type YearView } from '@/features/national-budget/home/lib/home-data'
import { populationOf } from '@/features/national-budget/home/lib/per-resident'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { BudgetNationalCatalog, BudgetNationalSeries } from '@/schemas/national-budget-api'
import type { NationalBudgetShareData } from '../templates/national-budget'
import { figureWords, MONTHS } from './words'

export const NATIONAL_BUDGET_SHARE_IMAGE_DEADLINE_MS = 4_000

const logger = createLogger('national-budget-share-image')

export type ShareLang = 'ro' | 'en'

/**
 * The spending lines large enough to have a part of the bar of their own, in a reader's words: the page explains „Asistență socială" as
 * „pensii, alocații, indemnizații" and „Cheltuieli de personal" as „salarii, contribuții și alte cheltuieli de personal". Any other line is
 * part of the rest.
 */
const PARTS: Readonly<Record<string, Readonly<Record<ShareLang, string>>>> = {
  'mfin.bgc.expenditure.social_assistance': { ro: 'pensii și alocații', en: 'pensions, benefits' },
  'mfin.bgc.expenditure.personnel': { ro: 'salarii', en: 'wages' },
  'mfin.bgc.expenditure.goods_services': { ro: 'bunuri, servicii', en: 'goods, services' },
}

/** The year's printed lines, as the page reads them. */
export type NationalBudgetShareFacts = {
  /** The execution lane's snapshot the figures were read under. */
  readonly snapshot: string
  readonly view: YearView
  /** Exact lei by item id; null where not printed. */
  readonly now: Readonly<Record<string, string | null>>
  /** Every read answered: only then is the image cached. */
  readonly complete: boolean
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

/**
 * The page's own grid reads for the year, with its inputs (`useYearLines` in useOfficialTotals and useHundred), so a
 * page that has read them leaves the image nothing to read: the national budget API's answers are shared in memory.
 */
const PAGE_READS: readonly (readonly string[])[] = [
  [TOTAL_ITEMS.revenue, TOTAL_ITEMS.spending, TOTAL_ITEMS.balance],
  [TOTAL_ITEMS.spending, ...SPENDING_PARTS],
  [TOTAL_ITEMS.revenue, ...REVENUE_PARTS],
]

/**
 * The lines (the 100-lei bar) are optional: their reads end at most this long (or half the whole
 * read's time) after the read starts, most of the service's 2.5 s, so a slow but healthy cold read still completes. An image drawn without
 * them is served uncached (`complete: false`), so the next request reads again.
 */
const OPTIONAL_READ_DEADLINE_MS = 2_000

/**
 * One year's lines with the page's input (the year's basis and period, the year and the same window a year earlier), read side by side.
 * Only the totals read is needed: a failed lines read leaves the total to stand alone (no 100-lei bar). With `opensDefault`, a year whose
 * bulletins don't finish (no spending) answers null, so the default year can be read in the time left.
 */
async function readYearLines(
  view: YearView,
  catalog: BudgetNationalCatalog,
  signal: AbortSignal | undefined,
  { opensDefault, optional }: { readonly opensDefault: boolean; readonly optional: AbortSignal | undefined },
): Promise<NationalBudgetShareFacts | null> {
  const snapshot = catalog.snapshots.execution
  const gridOf = (itemIds: readonly string[], within: AbortSignal | undefined = signal) =>
    fetchExecutionGrid({ itemIds: availableHomeSeriesItems(catalog, itemIds), basis: view.basis, period: { type: view.type, dates: [view.previous, view.label] } }, snapshot, within)
  // Only the totals hold the image: a lines read that has not answered within its own deadline is left out.
  const [totals, ...lines] = PAGE_READS.map((itemIds, index) => (index === 0 ? gridOf(itemIds) : gridOf(itemIds, optional).catch(() => null)))
  const grids = await Promise.all([totals!, ...lines])
  const results = new Map<string, BudgetNationalSeries>()
  for (const grid of grids) for (const result of grid?.results ?? []) if (!results.has(result.item.itemId)) results.set(result.item.itemId, result)
  const cellAt = (itemId: string, label: string): string | null => {
    const result = results.get(itemId)
    // Amounts in lei only, as the page reads them.
    if (!result || result.unit !== 'RON') return null
    return cellsOf(result).get(label)?.exact ?? null
  }
  const itemIds = [...results.keys()]
  const now = Object.fromEntries(itemIds.map((itemId) => [itemId, cellAt(itemId, view.label)]))
  if (opensDefault && !now[TOTAL_ITEMS.spending]) return null
  // A lines read that failed or ran out of time is null: the image stands without it, uncached.
  return { snapshot, view, now, complete: grids.every((grid) => grid !== null) }
}

/**
 * The figures of the year the page would show for `asked`; fails when a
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
  // The optional reads' time counts from here, the catalog read included, so they end well inside the service's.
  const optional = withDeadline(signal, Math.min(OPTIONAL_READ_DEADLINE_MS, deadlineMs / 2))
  try {
    const catalog = await fetchNationalCatalog(signal)
    // As on the page: a year without its population opens the default year.
    const offered = viewOfYear(catalog, asked)
    const view = populationOf(offered.year) === null ? viewOfYear(catalog, undefined) : offered
    const opensDefault = !view.partial && view.year !== defaultYear(catalog)
    return (
      (await readYearLines(view, catalog, signal, { opensDefault, optional })) ??
      (await readYearLines(viewOfYear(catalog, undefined), catalog, signal, { opensDefault: false, optional }))
    )
  } catch (error) {
    logger.warn('National budget share image read failed', {
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

// ──────────────────────────────────────────────────────────────── the card ──

/** „2025", or the year in progress from 1 January: „ianuarie–septembrie 2026", „January–September 2026". */
export function sharePeriodText(view: Pick<YearView, 'year' | 'partial' | 'month'>, lang: ShareLang): string {
  if (!view.partial) return String(view.year)
  const last = Number(view.month.slice(5))
  if (!Number.isInteger(last) || last < 1 || last > 12) return String(view.year)
  return `${last === 1 ? '' : `${MONTHS[lang][0]}–`}${MONTHS[lang][last - 1]} ${view.year}`
}

const TEXT = {
  ro: {
    source: 'Ministerul Finanțelor',
    who: 'Toate bugetele publice',
    name: 'Bugetul național',
    spent: (period: string) => `cheltuiți în ${period}`,
    hundred: (period: string) => `Din 100 de lei cheltuiți în ${period}`,
    rest: 'restul',
  },
  en: {
    source: 'Ministry of Finance',
    who: 'All public budgets',
    name: 'National budget',
    spent: (period: string) => `spent in ${period}`,
    hundred: (period: string) => `Of every 100 lei spent in ${period}`,
    rest: 'the rest',
  },
} as const

/**
 * The national budget card's model: the page's 100-lei spending lines, in whole lei by its own `hundredOf`, the largest by name while the
 * card has a plain word for them. Null (the ready-made card) without the year's totals, as the page's Bilanțul band.
 */
export function nationalBudgetShareData({ facts, locale }: { readonly facts: NationalBudgetShareFacts; readonly locale: ShareLang }): NationalBudgetShareData | null {
  const { view, now } = facts
  const spending = now[TOTAL_ITEMS.spending]
  // The page's Bilanțul stands only with both totals („Buletinul acestui an nu are totalurile."): so does the image.
  if (!spending || !now[TOTAL_ITEMS.revenue]) return null
  const text = TEXT[locale]
  const period = sharePeriodText(view, locale)
  // The page's 100-lei flow stands only with both sides' lines (person-flow.tsx).
  const revenueLines = REVENUE_PARTS.some((itemId) => Boolean(now[itemId]))
  const printed = SPENDING_PARTS.flatMap((itemId) => {
    const exact = now[itemId]
    return exact ? [{ key: itemId, label: itemId, hint: null, exact, before: null, change: null }] : []
  })
  const lines = revenueLines ? hundredOf(spending, printed, { label: text.rest, hint: '' }) : []
  const unnamed = lines.findIndex(({ key }) => !PARTS[key])
  const named = lines.slice(0, unnamed < 0 ? lines.length : unnamed).map(({ key, lei }) => ({ share: lei, name: PARTS[key]![locale] }))
  return {
    complete: facts.complete,
    source: text.source,
    who: text.who,
    name: text.name,
    ...figureWords(plotOf(spending) ?? 0, locale, 'RON'),
    line: text.spent(period),
    hundred: named.length > 0 ? { line: text.hundred(period), whole: { named, rest: { share: 100 - named.reduce((sum, { share }) => sum + share, 0), name: text.rest } } } : null,
  }
}

export async function loadNationalBudgetCard({ params, locale, signal }: {
  readonly params: { readonly year: number | undefined }; readonly locale: ShareLang; readonly signal: AbortSignal
}, readFacts?: (year: number | undefined) => Promise<NationalBudgetShareFacts | null>): Promise<NationalBudgetShareData | null> {
  const facts = await (readFacts ? readFacts(params.year) : readNationalBudgetShareFacts(params.year, undefined, signal))
  return facts ? nationalBudgetShareData({ facts, locale }) : null
}
