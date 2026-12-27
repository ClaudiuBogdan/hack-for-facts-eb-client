import { resolveAppliedNormalization } from '@/lib/normalization'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import { getEntityShareSnapshot } from '@/lib/api/entities'
import { fetchReportedMonths, fetchSpendingByChapter, type ReportedMonth } from '@/lib/api/entities-redesign'
import { DEFAULT_CURRENCY, DEFAULT_INFLATION_ADJUSTED, parseBooleanParam, parseCurrencyParam, resolveNormalizationSettings, type NormalizationInput } from '@/lib/globalSettings/params'
import { defaultYearRange, DEFAULT_SELECTED_YEAR } from '@/schemas/charts'
import { getInitialFilterState, GqlReportTypeEnum, toExecutionReportType, type GqlReportType, type ReportPeriodInput } from '@/schemas/reporting'
import { normalizeLocale } from '@/lib/i18n'
import type { EntityShareFilterContext, ShareLocale } from '@/features/entities/seo/entity-share-seo'
import { isPartialYear } from '@/components/entities/partial-year'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { getPeriodLabels } from '@/lib/period-utils'
import type { EntityShareModel } from '../templates/entity'
import { ended } from '../templates/kit/kit'
import type { Whole } from '../templates/kit/share-bar'
import { placesReadable } from '../places-file'
import { sharedBudgetPart } from '@/features/entities/seo/budget-part'
import { isCardName, visibleName } from '@/lib/share-image-name'
import { columnsOf, figureWords, MONTHS, SHORT_MONTHS, type ShareCurrency } from './words'

type EntityShareQuery = URLSearchParams

function readQueryString(query: EntityShareQuery, key: string): string | undefined {
  const value = query.get(key)
  if (typeof value === 'string' && value.length > 0) return value
  return undefined
}

function parseYear(rawYear: string | undefined): number {
  const year = Number(rawYear)
  if (!Number.isInteger(year)) return DEFAULT_SELECTED_YEAR
  if (year < defaultYearRange.start || year > defaultYearRange.end) return DEFAULT_SELECTED_YEAR
  return year
}

function parsePeriod(rawPeriod: string | undefined): 'YEAR' | 'MONTH' | 'QUARTER' {
  if (rawPeriod === 'MONTH' || rawPeriod === 'QUARTER' || rawPeriod === 'YEAR') {
    return rawPeriod
  }
  return 'YEAR'
}

function parseMonth(rawMonth: string | undefined): string {
  if (!rawMonth) return '01'
  if (/^\d{1,2}$/.test(rawMonth)) {
    const month = rawMonth.padStart(2, '0')
    if (Number(month) >= 1 && Number(month) <= 12) {
      return month
    }
  }
  return '01'
}

function parseQuarter(rawQuarter: string | undefined): string {
  if (rawQuarter === 'Q1' || rawQuarter === 'Q2' || rawQuarter === 'Q3' || rawQuarter === 'Q4') {
    return rawQuarter
  }
  return 'Q1'
}

function parseNormalization(rawNormalization: string | undefined): NormalizationInput {
  if (
    rawNormalization === 'total' ||
    rawNormalization === 'per_capita' ||
    rawNormalization === 'percent_gdp' ||
    rawNormalization === 'total_euro' ||
    rawNormalization === 'per_capita_euro'
  ) {
    return rawNormalization
  }

  return 'total'
}

function parseReportType(rawType: string | undefined): GqlReportType | undefined {
  const parsedType = GqlReportTypeEnum.safeParse(rawType)
  if (!parsedType.success) return undefined
  return parsedType.data
}

export function parseEntityShareFilterContext(query: EntityShareQuery): EntityShareFilterContext {
  const year = parseYear(readQueryString(query, 'year'))
  const period = parsePeriod(readQueryString(query, 'period'))
  const month = period === 'MONTH' ? parseMonth(readQueryString(query, 'month')) : undefined
  const quarter = period === 'QUARTER' ? parseQuarter(readQueryString(query, 'quarter')) : undefined

  const normalizationRaw = parseNormalization(readQueryString(query, 'normalization'))
  const {
    normalization,
    forcedOverrides: {
      currency: forcedCurrency,
      inflationAdjusted: forcedInflationAdjusted,
    },
  } = resolveNormalizationSettings(normalizationRaw)

  const urlCurrency = parseCurrencyParam(readQueryString(query, 'currency'))
  const urlInflationAdjusted = parseBooleanParam(readQueryString(query, 'inflation_adjusted'))
  const showPeriodGrowth = parseBooleanParam(readQueryString(query, 'show_period_growth')) ?? false

  // The card LABELS and FORMATS with this context, so it must carry what the
  // budget API applies: a cached or
  // hand-edited share URL asking for inflation-adjusted USD must not render
  // nominal RON amounts stamped "inflation adjusted" in dollars.
  const applied = resolveAppliedNormalization({
    normalization,
    currency: forcedCurrency ?? urlCurrency ?? DEFAULT_CURRENCY,
    inflation_adjusted:
      forcedInflationAdjusted ?? urlInflationAdjusted ?? DEFAULT_INFLATION_ADJUSTED,
    show_period_growth: showPeriodGrowth,
  })

  return {
    year,
    period,
    month,
    quarter,
    reportType: parseReportType(readQueryString(query, 'report_type')),
    mainCreditorCui: readQueryString(query, 'main_creditor_cui'),
    normalization,
    currency: applied.currency,
    inflationAdjusted: applied.inflationAdjusted,
    showPeriodGrowth,
    ...(readQueryString(query, 'latest') === '1' ? { orLastYear: true } : {}),
    lang: normalizeLocale(readQueryString(query, 'lang')) ?? undefined,
  }
}

const TEXT = {
  ro: {
    source: 'Ministerul Finanțelor',
    quarter: (quarter: string, year: string) => `trimestrul ${quarter} din ${year}`,
    shortQuarter: (quarter: string, year: string) => `T${quarter} ${year}`,
    soFar: (period: string) => `${period}, până acum`,
    last: (period: string) => `${period}, ultimul an cu date`,
    per: { total: '', per_capita: ' pe locuitor' },
    spent: (per: string, period: string) => `cheltuiți${per} în ${period}`,
    /** A negative amount: more was taken back than paid. */
    negative: (per: string, period: string) => `cheltuieli${per} în ${period}`,
    missing: (per: string, period: string | null) => `Fără date despre cheltuieli${per}${period ? ` în ${period}` : ''}`,
    prices: (base: number) => `la prețurile din ${base}`,
    /** What part of the institution's money the view holds. */
    part: { funder: 'doar o parte: un singur finanțator', own: 'fără instituțiile subordonate', both: 'un singur finanțator, fără subordonate' },
    /** Whose money it is, in the words of the site's list of institutions („Primărie Comună", „Consiliu Județean"). */
    hall: {
      municipality: () => 'Primăria municipiului',
      town: (county: string) => `Primăria orașului · județul ${county}`,
      commune: (county: string) => `Primăria comunei · județul ${county}`,
      sector: () => 'Primăria, București',
      county: () => 'Consiliul Județean',
    },
    seat: {
      municipality: (name: string) => name,
      town: (name: string, county: string) => `${name}, județul ${county}`,
      commune: (name: string, county: string) => `${name}, județul ${county}`,
      sector: (name: string) => `București, ${name.toLocaleLowerCase('ro-RO')}`,
      county: (_: string, county: string) => `Județul ${county}`,
    },
    central: { ministry: 'Minister', ministryWhole: 'Minister, cu instituțiile subordonate', agency: 'Agenție', institution: 'Instituție publică' },
    rest: 'restul',
  },
  en: {
    source: 'Ministry of Finance',
    quarter: (quarter: string, year: string) => `Q${quarter} ${year}`,
    shortQuarter: (quarter: string, year: string) => `Q${quarter} ${year}`,
    soFar: (period: string) => `${period}, so far`,
    last: (period: string) => `${period}, the last year with data`,
    per: { total: '', per_capita: ' per resident' },
    spent: (per: string, period: string) => `spent${per} in ${period}`,
    negative: (per: string, period: string) => `spending${per} in ${period}`,
    missing: (per: string, period: string | null) => (per ? `No data on spending${per}` : 'No spending data') + (period ? ` for ${period}` : ''),
    prices: (base: number) => `in ${base} prices`,
    part: { funder: 'one funder only', own: 'without subordinate institutions', both: 'one funder, without subordinates' },
    hall: {
      municipality: () => 'City hall',
      town: (county: string) => `Town hall · ${county} County`,
      commune: (county: string) => `Commune hall · ${county} County`,
      sector: () => 'Sector hall, Bucharest',
      county: () => 'County council',
    },
    seat: {
      municipality: (name: string) => name,
      town: (name: string, county: string) => `${name}, ${county} County`,
      commune: (name: string, county: string) => `${name}, ${county} County`,
      sector: (name: string) => `Bucharest, ${name.toLocaleLowerCase('en-US')}`,
      county: (_: string, county: string) => `${county} County`,
    },
    central: { ministry: 'Ministry', ministryWhole: 'Ministry, with subordinate institutions', agency: 'Agency', institution: 'Public institution' },
    rest: 'the rest',
  },
} as const

type Chapter = Readonly<Record<ShareLocale, string> & Partial<Record<`${ShareLocale}Short`, string>>> & { readonly long?: true }
/**
 * The functional chapters in one to three plain words, the same on every card, wide or narrow: the budget's own names („Locuințe, servicii și
 * dezvoltare publică") fit no part of a bar and say little to most readers. In Romanian only one has a shorter form; some
 * English words, which are longer, have one so that both languages name the same parts. The longest words (`long`) may be set smaller. A chapter that is not here goes into the rest.
 */
const CHAPTERS: Readonly<Record<string, Chapter>> = {
  '51': { ro: 'administrație', en: 'administration', enShort: 'admin', long: true },
  '53': { ro: 'cercetare', en: 'research' },
  '54': { ro: 'alte servicii', en: 'other services' },
  '55': { ro: 'datorie publică', en: 'public debt' },
  '60': { ro: 'apărare', en: 'defence' },
  '61': { ro: 'ordine publică', en: 'public order' },
  '65': { ro: 'educație', en: 'education', enShort: 'schools' },
  '66': { ro: 'sănătate', en: 'health' },
  '67': { ro: 'cultură', en: 'culture' },
  '68': { ro: 'social', en: 'welfare', enShort: 'social' },
  '70': { ro: 'locuințe și utilități', roShort: 'utilități', en: 'housing and utilities', enShort: 'utilities' },
  '74': { ro: 'mediu', en: 'environment', long: true },
  '80': { ro: 'economie', en: 'economy' },
  '81': { ro: 'energie', en: 'energy' },
  '83': { ro: 'agricultură', en: 'agriculture' },
  '84': { ro: 'transport', en: 'transport' },
}

const CURRENCIES: readonly ShareCurrency[] = ['RON', 'EUR', 'USD']

/**
 * The view's unit: the euro composites are their base views in euros (the currency is already EUR). A share of GDP
 * is no view the entity page keeps (it redirects to totals), so it has none here.
 */
function unitOf(normalization: EntityShareFilterContext['normalization']): 'total' | 'per_capita' | null {
  if (normalization === 'per_capita' || normalization === 'per_capita_euro') return 'per_capita'
  if (normalization === 'total' || normalization === 'total_euro') return 'total'
  return null
}

/** The period in words: „2025", „martie 2025", „trimestrul 2 din 2025"; `short` as a column's label: „mar. 2025", „T2 2025". */
function periodWords(label: string, locale: ShareLocale, short = false): string {
  const year = label.slice(0, 4)
  if (label.includes('Q')) return TEXT[locale][short ? 'shortQuarter' : 'quarter'](label.slice(-1), year)
  if (label.length > 4) return `${(short ? SHORT_MONTHS : MONTHS)[locale][Number(label.slice(5)) - 1]} ${year}`
  return year
}

/** The months a year that is not over has figures for: „ianuarie–noiembrie 2026"; `short`: „ian.–nov. 2026". */
function monthRange(months: readonly number[], year: string, locale: ShareLocale, short = false): string {
  const names = (short ? SHORT_MONTHS : MONTHS)[locale]
  const [first, last] = [Math.min(...months), Math.max(...months)]
  return `${first === last ? '' : `${names[first - 1]}–`}${names[last - 1]} ${year}`
}

/** The last month of a quarter is reported about this long after it. */
const REPORTED_AFTER_MS = 45 * 86_400_000

/**
 * The months reported of a period that is not over, none when they are not known; null when the period is whole. A year is not over by the
 * page's own rule. A quarter of such a year is whole with its three months; when they are not known, by the calendar.
 */
function openMonths({ period, reported, now, latestCompleteYear }: { readonly period: string; readonly reported: readonly number[]; readonly now: Date; readonly latestCompleteYear?: number | null }): readonly number[] | null {
  const year = period.slice(0, 4)
  const quarter = period.includes('Q') ? Number(period.slice(-1)) : null
  if ((quarter === null && period.length > 4) || !isPartialYear(year, 'YEAR', now, latestCompleteYear)) return null
  if (quarter === null) return reported
  if (reported.length === 0) return now.getTime() < Date.UTC(Number(year), quarter * 3, 1) + REPORTED_AFTER_MS ? [] : null
  const own = reported.filter((month) => Math.ceil(month / 3) === quarter)
  return new Set(own).size === 3 ? null : own
}

/** The name as the page writes it. The source cuts names at a hundred letters, also within a word: such a name ends with an ellipsis. */
function institutionName(name: string, locale: ShareLocale): string {
  const whole = formatEntityDisplayName(visibleName(name), locale)
  return whole.length < 99 ? whole : ended(whole.slice(0, whole.lastIndexOf(' ')))
}

/** The territory in the register's own letters, which the budget reports leave out („Șotânga", not „Sotanga"), without its rank. */
function territoryOf({ uat }: EntityShareSnapshotData, locale: ShareLocale) {
  if (!uat?.name || !uat.county_name) return null
  const kind = uat.level === 'county' ? 'county' : uat.kind
  if (!kind || !(kind in TEXT[locale].hall)) return null
  const county = formatEntityDisplayName(uat.county_name, locale)
  const name = kind === 'county' ? county : formatEntityDisplayName(uat.name, locale).replace(/^(Municipiul|Orașul|Oraș|Comuna)\s/u, '')
  const english = locale === 'en' ? (kind === 'sector' ? name.replace('Sectorul', 'Sector') : name === 'București' ? 'Bucharest' : name) : name
  return { kind: kind as keyof (typeof TEXT)['ro']['hall'], county, name: english, code: kind === 'county' ? uat.county_code : uat.siruta_code }
}

/**
 * What a central institution is, by its name; of a ministry whose main report is shown, also that the sum holds what the institutions under it
 * spent, which no other central one's record says. Undefined for the ministry's „acțiuni generale", an account of the state's and no institution.
 */
function centralKind({ name, default_report_type: report }: EntityShareSnapshotData): keyof (typeof TEXT)['ro']['central'] | undefined {
  if (/\bac[tțţ]iuni generale\b/iu.test(name)) return undefined
  if (/^ministerul (?!public\b)/iu.test(name)) return report === 'PRINCIPAL_AGGREGATED' ? 'ministryWhole' : 'ministry'
  return /^agen[tțţ]ia /iu.test(name) ? 'agency' : 'institution'
}

/**
 * Who the card is about. A town hall or county council, by the rule of the page's population (`is_territorial_executive`), is
 * named by its place, with its shape; communes and towns often share a name, so they carry their county. Any other institution
 * keeps its own name, and the line above it says where it is; of those of the whole country, what they are.
 */
function subjectOf(entity: EntityShareSnapshotData, locale: ShareLocale): Pick<EntityShareModel, 'who' | 'name' | 'place'> {
  const territory = territoryOf(entity, locale)
  const governs = entity.is_territorial_executive === undefined ? entity.is_uat : entity.is_territorial_executive
  if (territory && governs && territory.code) {
    const { kind, county, name, code } = territory
    return { who: TEXT[locale].hall[kind](county), name, place: { level: kind === 'county' ? 'county' : 'locality', code: String(code) } }
  }
  const central = entity.entity_type === 'central_authority'
  const kind = central ? centralKind(entity) : undefined
  const who = kind ? TEXT[locale].central[kind] : territory && !central ? TEXT[locale].seat[territory.kind](territory.name, territory.county) : null
  return { ...(who ? { who } : {}), name: institutionName(entity.name, locale) }
}

type ChapterAmount = Awaited<ReturnType<typeof fetchSpendingByChapter>>['chapters'][number]

/** The three largest chapters and the rest, in percent. Null when the shares would be untrue, or when there is only one. */
function wholeOf(chapters: readonly ChapterAmount[], locale: ShareLocale): Whole | null {
  const total = chapters.reduce((sum, { amount }) => sum + amount, 0)
  const sorted = [...chapters].sort((a, b) => b.amount - a.amount).filter(({ amount }) => amount > 0).slice(0, 3)
  const unnamed = sorted.findIndex(({ chapter }) => chapter === null || !CHAPTERS[chapter])
  const named = (unnamed < 0 ? sorted : sorted.slice(0, unnamed)).map(({ chapter, amount }) => {
    const { [locale]: name, [`${locale}Short` as const]: short, long } = CHAPTERS[chapter!]!
    return { share: (amount / total) * 100, name, ...(short ? { short } : {}), ...(long ? { long } : {}) }
  })
  const rest = 100 - named.reduce((sum, { share }) => sum + share, 0)
  // Corrections can make a chapter negative, and the others more than the whole.
  if (named.length === 0 || named[0]!.share >= 99.5 || rest < -0.5) return null
  return { named, rest: { share: Math.max(0, rest), name: TEXT[locale].rest } }
}

/** How many periods stand side by side: with more, an amount is not read at the size of a chat. */
const COLUMNS = 5

const selectedPeriod = (context: EntityShareFilterContext) => getInitialFilterState(context.period, context.year, context.month ?? '01', context.quarter ?? 'Q1')

/** The periods up to the page's own: the four before it for the columns; all years when the card may have to go back to the last one with figures. */
function periodsRead(context: EntityShareFilterContext): ReportPeriodInput {
  const { type, selection } = selectedPeriod(context)
  const end = selection.interval!.end
  const interval = (start: string) => ({ type, selection: { interval: { start, end } } }) as ReportPeriodInput
  if (context.orLastYear && type === 'YEAR') return interval(String(defaultYearRange.start))
  return interval(getPeriodLabels(interval(`${Number(end.slice(0, 4)) - COLUMNS}${end.slice(4)}`)).slice(-COLUMNS)[0]!)
}

/**
 * The period the card is about: the page's own, or, when its address names none and its year is empty, the last year with figures.
 * An institution that closed is not one without data.
 */
function shownPeriod(entity: EntityShareSnapshotData, context: EntityShareFilterContext): { readonly label: string; readonly spent: number | null; readonly last: boolean } {
  const own = selectedPeriod(context).selection.interval!.end
  const spent = entity.totalExpenses ?? null
  const before = spent === null && context.orLastYear && context.period === 'YEAR' ? entity.expenseTrend?.data?.filter(({ x }) => x < own) : undefined
  const last = before?.[before.length - 1]
  return last ? { label: last.x, spent: last.y, last: true } : { label: own, spent, last: false }
}

/**
 * The institution card's model: the page's selected view and nothing more, in finished words and numbers. The read's totals
 * already carry the view's normalisation and currency, so they are labelled, never recomputed. A place shows what its money
 * went to, any other institution its spending by year. A view the card cannot state faithfully (no name it may show, a share of GDP,
 * an unknown currency, a part of the money without figures) gets the section's card: `null`.
 */
export function entityShareModel({ entity, context, chapters, months = [], complete = true, locale, now = new Date() }: {
  readonly entity: EntityShareSnapshotData
  readonly context: EntityShareFilterContext
  /** The shown period's spending by chapter; empty when there is none, or it was not read. */
  readonly chapters: readonly ChapterAmount[]
  /** The months reported in the period's year, when it is not over, of any report type; empty when not known. */
  readonly months?: readonly ReportedMonth[]
  /** False when a read the card can do without failed. */
  readonly complete?: boolean
  readonly locale: ShareLocale
  readonly now?: Date
}): EntityShareModel | null {
  const name = entity.name?.trim()
  const currency = CURRENCIES.find((code) => code === context.currency)
  const unit = unitOf(context.normalization)
  if (!name || !currency || !unit) return null
  const subject = subjectOf({ ...entity, name }, locale)
  // Only a name written out in full stands on a card.
  if (!subject.place && !isCardName(name, entity.cui)) return null
  const text = TEXT[locale]
  const { label, spent, last } = shownPeriod(entity, context)
  const part = sharedBudgetPart({ ownReport: entity.entity_report_type, shownReport: entity.default_report_type, mainCreditorCui: context.mainCreditorCui, spent })
  if (part === null) return null
  const periods = getPeriodLabels(periodsRead(context)).filter((period) => period <= label).slice(-COLUMNS)
  const words = periodWords(label, locale)
  const per = text.per[unit]
  // A year with no price index yet has nominal figures: never stamped as adjusted (as the page does).
  const adjusted = context.inflationAdjusted && spent !== null && String(entity.notInflationAdjustedYear) !== label.slice(0, 4)
  const notes = [part === 'whole' ? undefined : text.part[part], adjusted && entity.cpiBaseYear ? text.prices(entity.cpiBaseYear) : undefined].filter((note) => note !== undefined)
  const reported = months.filter(({ reportType, mainCreditorCui }) => reportType === entity.default_report_type && (!context.mainCreditorCui || mainCreditorCui === context.mainCreditorCui)).map(({ month }) => month)
  const open = (period: string) => openMonths({ period, reported, now, latestCompleteYear: entity.latestCompleteYear })
  /** A period that is not over: by its months, or else only that the sum is so far. */
  const soFar = (period: string, months: readonly number[], short: boolean) => (months.length > 0 ? monthRange(months, period.slice(0, 4), locale, short) : text.soFar(periodWords(period, locale, short)))
  const said = (when: string) => text[(spent ?? 0) < 0 ? 'negative' : 'spent'](per, when)
  // In lei the chapters must add up to the figure; in another unit they are the same shares of it.
  const sum = chapters.reduce((total, { amount }) => total + amount, 0)
  const nominal = unit === 'total' && currency === 'RON' && !adjusted
  const agrees = spent !== null && spent > 0 && (!nominal || Math.abs(sum / spent - 1) < 0.01)
  const amounts = new Map((entity.expenseTrend?.data ?? []).map(({ x, y }) => [x, y]))
  // The card's own period must be the figure above it: a year without a price index stands in nominal lei, the years before it in real ones.
  const comparable = String(entity.notInflationAdjustedYear) !== label.slice(0, 4) && (amounts.get(label) ?? null) === spent
  /** The label of a period that is not over, in full; null for any other. */
  const unfinished = (period: string) => {
    const months = open(period)
    return months ? soFar(period, months, true) : null
  }
  const running = open(label)
  const [full, short] = running ? [soFar(label, running, false), soFar(label, running, true)] : [last ? text.last(words) : words, null]
  return {
    complete,
    source: text.source,
    ...subject,
    ...(spent === null ? { figure: null, unit: '' } : figureWords(spent, locale, currency)),
    // An address without a period asked for none: only that there are no figures at all is said.
    line: spent === null ? text.missing(per, context.orLastYear ? null : words) : said(full),
    ...(spent !== null && short !== null && short !== full ? { shortLine: said(short) } : {}),
    ...(notes.length > 0 ? { notes } : {}),
    bar: subject.place && agrees ? wholeOf(chapters, locale) : null,
    columns: subject.place || !comparable ? [] : columnsOf(periods.map((period) => ({ label: periodWords(period, locale, true), value: amounts.get(period) ?? null, unfinished: unfinished(period) })), locale, currency),
  }
}

/**
 * What a place's money went to is worth waiting this long, and no longer than this after the start: the service gives up after
 * 3.5 s, the drawing included. Without it the card is drawn plain, and kept by nobody.
 */
const CHAPTERS_MS = 1_500
const ALL_READS_MS = 2_700
/** The months are read beside the figures and hold nothing up: later than this after them, the card says „până acum", and is kept like any other. */
const MONTHS_MS = 300

type EntityParams = { readonly cui: string; readonly context: EntityShareFilterContext }
/** Of the first read's answer: enough to know what kind of institution it is, and whether its year is over. */
type Known = { readonly entity: { readonly reference: { readonly isTerritorialExecutive?: boolean } | null; readonly budget: { readonly latestCompleteYear?: number | null } | null } | null }

export async function loadEntityCard({ params, locale, signal }: { params: EntityParams; locale: ShareLocale; signal: AbortSignal }): Promise<EntityShareModel | null> {
  const { cui, context } = params
  const started = performance.now()
  const isUnfinished = (latestCompleteYear: number | null | undefined) => context.period !== 'MONTH' && isPartialYear(String(context.year), 'YEAR', new Date(), latestCompleteYear)
  let reported: Promise<readonly ReportedMonth[]> | undefined
  const entity = await getEntityShareSnapshot({
    cui, reportPeriod: selectedPeriod(context), trendPeriod: periodsRead(context), reportType: toExecutionReportType(context.reportType as GqlReportType | undefined), mainCreditorCui: context.mainCreditorCui,
    normalization: context.normalization, currency: context.currency, inflation_adjusted: context.inflationAdjusted,
    // The page switches its trend to growth, never its amounts; the card draws amounts.
    show_period_growth: false,
  }, {
    signal,
    // The first of the two reads says what the institution is. A place gets its months with its chapters; any other beside the second read.
    readSource: async (key, load) => {
      const answer = await load(signal)
      const known = key[0] === 'entityBudgetMetadata' ? (answer as Known).entity : null
      if (known && !known.reference?.isTerritorialExecutive && isUnfinished(known.budget?.latestCompleteYear)) reported = fetchReportedMonths({ cui, year: context.year }, signal).catch(() => [])
      return answer
    },
  })
  if (!entity || (context.reportType !== undefined && entity.default_report_type !== context.reportType)) return null
  // Without the base year nobody knows which years have real prices: a year past it came back empty, and is not without data.
  if (context.inflationAdjusted && entity.expenseTrend && !entity.cpiBaseYear) throw new Error('The price index could not be read')
  const { label, spent, last } = shownPeriod(entity, context)
  const isPlace = subjectOf(entity, locale).place !== undefined
  const read = isPlace && (spent ?? 0) > 0
    ? await fetchSpendingByChapter(
        {
          cui, reportPeriod: last ? getInitialFilterState('YEAR', Number(label), '01', 'Q1') : selectedPeriod(context), reportType: entity.default_report_type,
          ...(context.mainCreditorCui ? { mainCreditorCui: context.mainCreditorCui } : {}),
          withMonths: !last && isUnfinished(entity.latestCompleteYear),
        },
        AbortSignal.any([signal, AbortSignal.timeout(Math.max(0, Math.min(CHAPTERS_MS, Math.round(started + ALL_READS_MS - performance.now()))))]),
      ).catch(() => null)
    : { chapters: [], months: reported ? await Promise.race([reported, new Promise<readonly []>((resolve) => setTimeout(resolve, MONTHS_MS, []))]) : [] }
  const complete = read !== null && (!isPlace || (await placesReadable()))
  return entityShareModel({ entity, context, chapters: read?.chapters ?? [], months: read?.months ?? [], complete, locale })
}
