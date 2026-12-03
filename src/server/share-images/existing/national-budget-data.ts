import { fetchExecutionGrid, fetchNationalCatalog, fetchObservations } from '@/features/national-budget/analytics/api/national-budget-api'
import { cellsOf } from '@/features/national-budget/analytics/lib/analytics-data'
import { absDecimal, exactChange, isNegative, plotOf } from '@/features/national-budget/analytics/lib/exact'
import { hundredOf } from '@/features/national-budget/home/hooks/use-person-data'
import { gdpNumber } from '@/features/national-budget/home/lib/home-format'
import { SAFE_SPENDING_ITEM, SPENDING_PARTS, TOTAL_ITEMS, availableHomeSeriesItems, defaultYear, gdpOf, viewOfYear, type YearView } from '@/features/national-budget/home/lib/home-data'
import { perResident, populationOf } from '@/features/national-budget/home/lib/per-resident'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { BudgetNationalCatalog } from '@/schemas/national-budget-api'
import type { StackSegment } from '../templates/parts'
import type { NationalBudgetShareData } from '../templates/national-budget'
import { percent, shortMoney } from '../templates/format'

export const NATIONAL_BUDGET_SHARE_IMAGE_DEADLINE_MS = 4_000

const logger = createLogger('national-budget-share-image')

export type ShareLang = 'ro' | 'en'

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

/** The year's printed lines, and the same window a year earlier, as the page's Bilanțul band reads them. */
export type NationalBudgetShareFacts = {
  /** The execution lane's snapshot the figures were read under. */
  readonly snapshot: string
  readonly view: YearView
  /** Exact lei by item id, for the year and for the same window a year earlier; null where not printed. */
  readonly now: Readonly<Record<string, string | null>>
  readonly before: Readonly<Record<string, string | null>>
  /** The balance's printed share of GDP (a signed fraction), as `gdpOf` reads it; null when not printed. */
  readonly gdpBalanceShare: string | null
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

const LINE_ITEMS: readonly string[] = [TOTAL_ITEMS.spending, TOTAL_ITEMS.revenue, TOTAL_ITEMS.balance, ...SPENDING_PARTS]

/**
 * One year's lines with the page's input (the year's basis and period, the year and the same window a year earlier),
 * and the GDP shares its release prints (`gdpSharesOptions`), read side by side.
 */
async function readYearLines(view: YearView, catalog: BudgetNationalCatalog, signal: AbortSignal | undefined): Promise<NationalBudgetShareFacts> {
  const snapshot = catalog.snapshots.execution
  const itemIds = availableHomeSeriesItems(catalog, LINE_ITEMS)
  const [grid, shares] = await Promise.all([
    fetchExecutionGrid({ itemIds, basis: view.basis, period: { type: view.type, dates: [view.previous, view.label] } }, snapshot, signal),
    fetchObservations({ months: [view.month], measures: ['GDP_SHARE'], lineItems: ['venituri totale', 'cheltuieli totale', 'excedent(+) / deficit(-)'] }, snapshot, signal),
  ])
  const cellAt = (itemId: string, label: string): string | null => {
    const result = grid.results.find((entry) => entry.item.itemId === itemId)
    // Amounts in lei only, as the page reads them.
    if (!result || result.unit !== 'RON') return null
    return cellsOf(result).get(label)?.exact ?? null
  }
  return {
    snapshot,
    view,
    now: Object.fromEntries(itemIds.map((itemId) => [itemId, cellAt(itemId, view.label)])),
    before: Object.fromEntries(itemIds.map((itemId) => [itemId, cellAt(itemId, view.previous)])),
    gdpBalanceShare: gdpOf({ catalog, shares: shares.rows, denominators: [], year: view.year }).share(TOTAL_ITEMS.balance),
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
    if (!facts.now[TOTAL_ITEMS.spending] && !view.partial && view.year !== defaultYear(catalog)) {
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

const NUMBER_TAG: Readonly<Record<ShareLang, string>> = { ro: 'ro-RO', en: 'en-GB' }

function monthWord(month: number, lang: ShareLang): string {
  return new Intl.DateTimeFormat(NUMBER_TAG[lang], { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, month - 1, 1)))
}

/** „2025", or the year in progress from 1 January: „ianuarie–septembrie 2026", „January–September 2026". */
export function sharePeriodText(view: Pick<YearView, 'year' | 'partial' | 'month'>, lang: ShareLang): string {
  if (!view.partial) return String(view.year)
  const last = Number(view.month.slice(5))
  if (!Number.isInteger(last) || last < 1 || last > 12) return String(view.year)
  return last === 1 ? `${monthWord(1, lang)} ${view.year}` : `${monthWord(1, lang)}–${monthWord(last, lang)} ${view.year}`
}

const TEXT = {
  ro: {
    previous: (view: YearView) => (view.partial ? `aceleași luni din ${view.year - 1}` : String(view.year - 1)),
    versus: (change: string, previous: string) => `${change} față de ${previous}`,
    perResident: (amount: string) => `${amount} pe locuitor`,
    other: 'Altele',
  },
  en: {
    previous: (view: YearView) => (view.partial ? `the same months of ${view.year - 1}` : String(view.year - 1)),
    versus: (change: string, previous: string) => `${change} on ${previous}`,
    perResident: (amount: string) => `${amount} per resident`,
    other: 'Other',
  },
} as const

/**
 * „+12%", „−4,2%": the page's `changeText` rule (one decimal under ten, rounded on the exact amounts), written in the
 * request's language rather than the reader's ambient one.
 */
function changeOf(now: string | null | undefined, before: string | null | undefined, lang: ShareLang): string | null {
  if (!now || !before) return null
  const precise = exactChange(now, before, 1)
  if (precise === null) return null
  if (precise === 0) return '0%'
  const digits = Math.abs(precise) < 10 ? 1 : 0
  const shown = digits === 1 ? precise : exactChange(now, before, 0)
  if (shown === null) return null
  const number = new Intl.NumberFormat(NUMBER_TAG[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(shown))
  return `${shown > 0 ? '+' : '−'}${number}%`
}

/** Billions and millions with one decimal, as the page writes amounts („808,7 mld. lei"). */
const money = (exact: string, lang: ShareLang): string => shortMoney(plotOf(exact) ?? 0, lang, { digits: 1 })

/**
 * The national budget image's model: the page's Bilanțul band (spending, revenue, the cash balance and its share of
 * GDP, interest) and its 100-lei spending lines, in the request's language. Shares come from the page's own
 * `hundredOf`; changes from its exact-decimal rule. Null (the static image) without the year's spending.
 */
export function nationalBudgetShareData({ facts, locale }: { readonly facts: NationalBudgetShareFacts; readonly locale: ShareLang }): NationalBudgetShareData | null {
  const { view, now, before } = facts
  const spending = now[TOTAL_ITEMS.spending]
  if (!spending) return null
  const text = TEXT[locale]
  const previous = text.previous(view)
  const lei = perResident(spending, view.year)
  const perPerson = lei === null || !Number.isFinite(lei) ? null : text.perResident(shortMoney(Math.round(lei), locale))
  const spendingChange = changeOf(spending, before[TOTAL_ITEMS.spending], locale)
  const spendingNote = [spendingChange ? text.versus(spendingChange, previous) : null, perPerson].filter(Boolean).join(' · ') || null
  const revenue = now[TOTAL_ITEMS.revenue]
  const balance = now[TOTAL_ITEMS.balance]
  const gdp = gdpNumber(facts.gdpBalanceShare === null ? null : facts.gdpBalanceShare.replace(/^-/u, ''), 2)
  const interest = now['mfin.bgc.expenditure.interest']
  const named = SPENDING_PARTS.flatMap((itemId) => {
    const exact = now[itemId]
    return exact ? [{ key: itemId, label: partLabel(itemId, locale), hint: null, exact, before: before[itemId] ?? null, change: null }] : []
  })
  const lines = hundredOf(spending, named, { label: text.other, hint: '' })
  const top = lines.filter((line) => !line.rest).slice(0, 4)
  const others = lines.filter((line) => !top.includes(line)).reduce((sum, line) => sum + line.lei, 0)
  const uses: StackSegment[] = [...top.filter((line) => line.lei > 0).map((line) => ({ label: line.label, share: line.lei })), ...(others > 0 ? [{ label: text.other, share: others }] : [])]
  return {
    period: sharePeriodText(view, locale),
    spending: money(spending, locale),
    spendingNote,
    revenue: revenue ? { value: money(revenue, locale), change: changeOf(revenue, before[TOTAL_ITEMS.revenue], locale) } : null,
    balance: balance && balance !== '0' ? { kind: isNegative(balance) ? 'deficit' : 'surplus', value: money(absDecimal(balance), locale), gdp: gdp === null ? null : percent(gdp, locale) } : null,
    interest: interest ? { value: money(interest, locale), change: changeOf(interest, before['mfin.bgc.expenditure.interest'], locale) } : null,
    uses,
  }
}

export async function loadNationalBudgetCard({ params, locale, signal }: {
  readonly params: { readonly year: number | undefined }; readonly locale: ShareLang; readonly signal: AbortSignal
}, readFacts?: (year: number | undefined) => Promise<NationalBudgetShareFacts | null>): Promise<NationalBudgetShareData | null> {
  const facts = await (readFacts ? readFacts(params.year) : readNationalBudgetShareFacts(params.year, undefined, signal))
  return facts ? nationalBudgetShareData({ facts, locale }) : null
}
