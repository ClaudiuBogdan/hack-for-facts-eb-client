import { fetchExecutionGrid, fetchNationalCatalog, fetchObservations } from '@/features/national-budget/analytics/api/national-budget-api'
import { cellsOf } from '@/features/national-budget/analytics/lib/analytics-data'
import { absDecimal, exactChange, exactCompact, isNegative, plotOf } from '@/features/national-budget/analytics/lib/exact'
import { hundredOf } from '@/features/national-budget/home/hooks/use-person-data'
import { gdpNumber } from '@/features/national-budget/home/lib/home-format'
import { REVENUE_PARTS, SAFE_SPENDING_ITEM, SPENDING_PARTS, TOTAL_ITEMS, availableHomeSeriesItems, defaultYear, gdpOf, viewOfYear, type YearView } from '@/features/national-budget/home/lib/home-data'
import { POPULATION_SOURCE, perResident, populationOf } from '@/features/national-budget/home/lib/per-resident'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { BudgetNationalCatalog } from '@/schemas/national-budget-api'
import type { StackSegment } from '../templates/parts'
import type { NationalBudgetShareData } from '../templates/national-budget'
import { percent, shortMoney } from '../templates/format'
import type { BudgetNationalSeries } from '@/schemas/national-budget-api'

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
  /** Every read answered (the lines and the GDP share too): only then is the image cached. */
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
 * The lines (the 100-lei bar) and the GDP share are optional: their reads end at most this long (or half the whole
 * read's time) after the read starts, most of the service's 2.5 s, so a slow but healthy cold read still completes. An image drawn without
 * them is served uncached (`complete: false`), so the next request reads again.
 */
const OPTIONAL_READ_DEADLINE_MS = 2_000

/**
 * One year's lines with the page's input (the year's basis and period, the year and the same window a year earlier),
 * and the GDP shares its release prints (`gdpSharesOptions`), read side by side. Only the totals read is needed: a
 * failed lines read leaves the totals to stand alone (no 100-lei bar), and the GDP read is a note with its own short
 * deadline. With `opensDefault`, a year whose bulletins don't finish (no spending) answers null at once, without
 * waiting for its GDP share, so the default year can be read in the time left.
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
  const dropGdp = new AbortController()
  const gdpSignal = optional ? AbortSignal.any([optional, dropGdp.signal]) : dropGdp.signal
  const shares = fetchObservations({ months: [view.month], measures: ['GDP_SHARE'], lineItems: ['venituri totale', 'cheltuieli totale', 'excedent(+) / deficit(-)'] }, snapshot, gdpSignal).catch(() => undefined)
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
  if (opensDefault && !now[TOTAL_ITEMS.spending]) {
    dropGdp.abort()
    return null
  }
  // A read that failed or ran out of time is `undefined` (a lines grid: null): the image stands without it, uncached.
  const gdp = await shares
  return {
    snapshot,
    view,
    now,
    before: Object.fromEntries(itemIds.map((itemId) => [itemId, cellAt(itemId, view.previous)])),
    gdpBalanceShare: gdp ? gdpOf({ catalog, shares: gdp.rows, denominators: [], year: view.year }).share(TOTAL_ITEMS.balance) : null,
    // A GDP read the reader had to stop (`truncated`) may have missed the balance's share: incomplete too.
    complete: gdp !== undefined && !gdp.truncated && grids.every((grid) => grid !== null),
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
    perResident: (amount: string, provisional: boolean) => `${amount} pe locuitor${provisional ? ' (populație provizorie)' : ''}`,
    other: 'Altele',
    units: { billion: 'mld.\u00a0lei', million: 'mil.\u00a0lei', lei: 'lei' },
  },
  en: {
    previous: (view: YearView) => (view.partial ? `the same months of ${view.year - 1}` : String(view.year - 1)),
    versus: (change: string, previous: string) => `${change} on ${previous}`,
    perResident: (amount: string, provisional: boolean) => `${amount} per resident${provisional ? ' (provisional population)' : ''}`,
    other: 'Other',
    units: { billion: 'bn\u00a0lei', million: 'M\u00a0lei', lei: 'lei' },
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

/**
 * An amount as the page's `moneyText` writes it: `exactCompact` rounds on the exact digits („2049999999.99999999" is
 * „2,0 mld. lei", never a float's 2,1), with the page's unit words, in the request's language.
 */
function money(exact: string, lang: ShareLang): string {
  const compact = exactCompact(exact, lang)
  if (!compact) return shortMoney(plotOf(exact) ?? 0, lang, { digits: 1 })
  const units = TEXT[lang].units
  return `${compact.value}\u00a0${compact.scale === 'billion' ? units.billion : compact.scale === 'million' ? units.million : units.lei}`
}

/**
 * The national budget image's model: the page's Bilanțul band (spending, revenue, the cash balance and its share of
 * GDP, interest) and its 100-lei spending lines, in the request's language. Shares come from the page's own
 * `hundredOf`; changes from its exact-decimal rule. Null (the static image) without the year's spending.
 */
export function nationalBudgetShareData({ facts, locale }: { readonly facts: NationalBudgetShareFacts; readonly locale: ShareLang }): NationalBudgetShareData | null {
  const { view, now, before } = facts
  const spending = now[TOTAL_ITEMS.spending]
  // The page's Bilanțul stands only with both totals („Buletinul acestui an nu are totalurile."): so does the image.
  if (!spending || !now[TOTAL_ITEMS.revenue]) return null
  const text = TEXT[locale]
  const previous = text.previous(view)
  const lei = perResident(spending, view.year)
  const provisional = (POPULATION_SOURCE.provisional as readonly number[]).includes(view.year)
  const perPerson = lei === null || !Number.isFinite(lei) ? null : text.perResident(money(String(Math.round(lei)), locale), provisional)
  const spendingChange = changeOf(spending, before[TOTAL_ITEMS.spending], locale)
  const spendingNote = [spendingChange ? text.versus(spendingChange, previous) : null, perPerson].filter(Boolean).join(' · ') || null
  // The headline names the comparison; without a headline change, each figure's change names it itself.
  const changeText = (exactNow: string, exactBefore: string | null | undefined) => {
    const change = changeOf(exactNow, exactBefore, locale)
    return change && !spendingChange ? text.versus(change, previous) : change
  }
  const revenue = now[TOTAL_ITEMS.revenue]
  const balance = now[TOTAL_ITEMS.balance]
  const balanced = balance === null || balance === undefined || plotOf(balance) === 0
  const gdp = gdpNumber(facts.gdpBalanceShare === null ? null : facts.gdpBalanceShare.replace(/^-/u, ''), 2)
  const interest = now['mfin.bgc.expenditure.interest']
  // The page's 100-lei flow stands only with both totals and both sides' lines (person-flow.tsx).
  const revenueLines = REVENUE_PARTS.some((itemId) => Boolean(now[itemId]))
  const named = SPENDING_PARTS.flatMap((itemId) => {
    const exact = now[itemId]
    return exact ? [{ key: itemId, label: partLabel(itemId, locale), hint: null, exact, before: before[itemId] ?? null, change: null }] : []
  })
  const lines = revenue && revenueLines ? hundredOf(spending, named, { label: text.other, hint: '' }) : []
  const top = lines.filter((line) => !line.rest).slice(0, 4)
  const others = lines.filter((line) => !top.includes(line)).reduce((sum, line) => sum + line.lei, 0)
  const uses: StackSegment[] = top.length ? [...top.filter((line) => line.lei > 0).map((line) => ({ label: line.label, share: line.lei })), ...(others > 0 ? [{ label: text.other, share: others }] : [])] : []
  return {
    complete: facts.complete,
    period: sharePeriodText(view, locale),
    spending: money(spending, locale),
    spendingNote,
    revenue: revenue ? { value: money(revenue, locale), change: changeText(revenue, before[TOTAL_ITEMS.revenue]) } : null,
    balance: balanced ? null : { kind: isNegative(balance) ? 'deficit' : 'surplus', value: money(absDecimal(balance), locale), gdp: gdp === null ? null : percent(gdp, locale) },
    interest: interest ? { value: money(interest, locale), change: changeText(interest, before['mfin.bgc.expenditure.interest']) } : null,
    uses,
  }
}

export async function loadNationalBudgetCard({ params, locale, signal }: {
  readonly params: { readonly year: number | undefined }; readonly locale: ShareLang; readonly signal: AbortSignal
}, readFacts?: (year: number | undefined) => Promise<NationalBudgetShareFacts | null>): Promise<NationalBudgetShareData | null> {
  const facts = await (readFacts ? readFacts(params.year) : readNationalBudgetShareFacts(params.year, undefined, signal))
  return facts ? nationalBudgetShareData({ facts, locale }) : null
}
