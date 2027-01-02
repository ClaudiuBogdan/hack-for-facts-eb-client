import { z } from 'zod'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { RECORDS_PAGE, RECORDS_WINDOW, type RecordRow, type Records } from '../api/procurement-analytics-api'
import {
  FIRST_MONTH,
  groupParam,
  POPULATIONS,
  queryOf,
  recordsViewSearch,
  searchOf,
  unreadParams,
  urlSearchOf,
  type AnalyticsSearch,
  type AnalyticsUrlSearch,
  type PopulationId,
  type Query,
  type RecordsView,
  type ResolvedPeriod,
} from '../lib/analytics-model'
import { holdsOldPortal } from '../lib/direct-years'
import { jsonSchema, NO_INPUT, NO_INPUT_SCHEMA, parse, siteLink, type Locale } from './procurement-webmcp-tools'

/**
 * The analytics page's WebMCP tools (`/procurement/analytics`; contract C11, webmcp-procurement-07):
 * - `select_procurement_records` sets the page's question to the records list of one population, by buyer, supplier,
 *   period and order, as its own controls write it (filters not given are turned off);
 * - `get_procurement_records` reads the first page of that list as the page holds it (at most 25 rows), never a later
 *   page (those are a signed-in reader's) and never by a read of its own.
 *
 * Rows carry only what the list prints: a direct purchase's supplier the site does not name (D6) is `withheld`, with no
 * name and no code; a framework agreement's row lists no amount (its only amount is a ceiling).
 */

/** The populations as the tools name them, and as the page's `tip` writes them. */
export const RECORD_TYPES = ['direct-purchases', 'contract-awards', 'framework-agreements'] as const
export type RecordType = (typeof RECORD_TYPES)[number]
const TIP_OF: Readonly<Record<RecordType, PopulationId>> = { 'direct-purchases': 'directe', 'contract-awards': 'contracte', 'framework-agreements': 'acorduri' }
const TYPE_OF: Readonly<Record<PopulationId, RecordType>> = { directe: 'direct-purchases', contracte: 'contract-awards', acorduri: 'framework-agreements' }

/**
 * What a row's `valueRon` is, per population, as the page's list and its „Cum am calculat" define it: a direct
 * purchase's counted value (lei, without VAT), a contract's awarded value (lei, provisional; the list does not
 * state its VAT), which may be an order under a framework agreement, and for a framework agreement none.
 */
export const VALUE_BASIS: Readonly<Record<PopulationId, string>> = {
  directe: 'counted-direct-purchase-value-ron-excluding-vat',
  contracte: 'awarded-value-ron-provisional-vat-not-stated',
  acorduri: 'none-listed-framework-ceiling-is-not-spend',
}

const CUI_INPUT = z
  .string()
  .trim()
  .regex(/^(?:RO)?\s*\d{2,12}$/iu, 'must be a fiscal code (CUI): 2 to 12 digits, with or without RO')
const MONTH_INPUT = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/u, 'must be a month as YYYY-MM')

/** `select_procurement_records`' input. Exported for its tests and the agent guide's examples. */
export const ProcurementRecordsInput = z
  .object({
    type: z
      .enum(RECORD_TYPES)
      .describe('Which records: direct-purchases (SEAP direct acquisitions), contract-awards (contracts awarded; may include orders under framework agreements) or framework-agreements.'),
    buyerCui: CUI_INPUT.optional().describe('The buying institution’s fiscal code (CUI), for example "4305857".'),
    supplierCui: CUI_INPUT.optional().describe('The supplier’s fiscal code (CUI), for example "14837428".'),
    year: z.number().int().min(Number(FIRST_MONTH.slice(0, 4))).max(2099).optional().describe('One calendar year, for example 2024; a year whose data is not complete yet runs to the data’s last month, and one after the data gives the latest 12 months.'),
    fromMonth: MONTH_INPUT.optional().describe('First month of a period, as YYYY-MM (with toMonth; not with year).'),
    toMonth: MONTH_INPUT.optional().describe('Last month of a period, as YYYY-MM (with fromMonth).'),
    order: z.enum(['value', 'newest']).optional().describe('value: largest first (not for framework-agreements); newest: newest first. Default: value where the type has one, else newest.'),
  })
  .strict()
  .refine((input) => (input.fromMonth === undefined) === (input.toMonth === undefined), { path: ['fromMonth'], message: 'give both fromMonth and toMonth, or neither' })
  .refine((input) => input.year === undefined || input.fromMonth === undefined, { path: ['year'], message: 'give a year or a fromMonth–toMonth period, not both' })
  .refine((input) => input.fromMonth === undefined || input.toMonth === undefined || input.fromMonth <= input.toMonth, { path: ['toMonth'], message: 'must not be before fromMonth' })
  .refine((input) => input.fromMonth === undefined || input.fromMonth >= FIRST_MONTH, { path: ['fromMonth'], message: `must not be before ${FIRST_MONTH}` })
  .refine((input) => !(input.type === 'framework-agreements' && input.order === 'value'), { path: ['order'], message: 'value is not offered for framework-agreements (a ceiling is not a value); use newest' })
export type ProcurementRecordsSelection = z.infer<typeof ProcurementRecordsInput>
const RECORDS_INPUT_SCHEMA = jsonSchema(ProcurementRecordsInput)

/**
 * The page's address for a selection: its own keys, as its controls write them (`urlSearchOf`, `recordsViewSearch`),
 * grouped as the records list, on its first page. Other filters are not carried.
 */
export function recordsSearchOf(selection: ProcurementRecordsSelection): AnalyticsUrlSearch {
  const strings: AnalyticsSearch = {
    tip: TIP_OF[selection.type],
    dupa: 'inregistrari',
    ...(selection.buyerCui ? { cumparator: selection.buyerCui } : {}),
    ...(selection.supplierCui ? { furnizor: selection.supplierCui } : {}),
    ...(selection.year !== undefined ? { perioada: String(selection.year) } : {}),
    ...(selection.fromMonth && selection.toMonth ? { perioada: `${selection.fromMonth}..${selection.toMonth}` } : {}),
  }
  const query = queryOf(strings)
  const sort = selection.order === 'value' ? 'value_desc' : selection.order === 'newest' ? 'date_desc' : undefined
  return { ...urlSearchOf(query), ...(sort ? recordsViewSearch({ sort, page: 1 }, query) : {}) }
}

/** The records' first page as the page's query cache holds it now: no read of its own. */
export type RecordsPageRead =
  | { readonly status: 'pending' }
  | { readonly status: 'error' }
  | { readonly status: 'ready'; readonly data: Records; readonly fetching: boolean }

export type ProcurementAnalyticsToolsContext = {
  readonly siteUrl: string
  readonly locale: Locale
  /** The language the address names (`?lang=`), kept on the links the tools return; null when it names none. */
  readonly addressLang: Locale | null
  /** The page's address when a tool runs (path and search). */
  readonly readHref: () => string
  /** The address's values as the page reads them, and the question they make. */
  readonly strings: AnalyticsSearch
  readonly query: Query
  readonly view: RecordsView
  /** The months the answer covers once the cutoff is read; null before. */
  readonly period: ResolvedPeriod | null
  /** The population's last month with data (the source line's „date disponibile până în"); null before it is read. */
  readonly dataThrough: string | null
  /** The first award day the contract figures count; null while the API does not say it. */
  readonly contractFloor: string | null
  /** The cutoff could not be read: the page lists nothing, with a retry. */
  readonly cutoffFailed: boolean
  /** The first page of the records, from the page's cache. */
  readonly readFirstPage: () => RecordsPageRead
  /** Writes the page's address as its own controls do (the site's keys, such as `lang`, kept); resolves to the new address. */
  readonly navigate: (search: AnalyticsUrlSearch) => Promise<string>
}

/** The address keys of filters a selection does not set (category, place, procedure, title words, value range). */
function otherFiltersOf(query: Query): readonly string[] {
  const written = searchOf(query)
  const own = new Set(['tip', 'perioada', 'cumparator', 'furnizor', 'dupa', 'masura'])
  return Object.keys(written).filter((key) => !own.has(key))
}

export function buildProcurementAnalyticsTools(context: ProcurementAnalyticsToolsContext): readonly WebMcpTool[] {
  const { siteUrl, locale, addressLang } = context
  const link = (path: string) => siteLink(siteUrl, path, addressLang, locale)

  const questionOut = () => {
    const { query, period } = context
    return {
      type: TYPE_OF[query.tip],
      buyerCui: query.filters.cumparator?.values[0] ?? null,
      supplierCui: query.filters.furnizor?.values[0] ?? null,
      // The months the page answers for; `replacedWithRecentMonths`: the period asked lies after the data.
      period: period === null ? null : { from: period.from, to: period.to, throughDataCutoff: period.throughCutoff, replacedWithRecentMonths: period.replaced },
      order: context.view.sort === 'date_desc' ? 'newest' : 'value',
      otherFilters: otherFiltersOf(query),
      // Address values the page could not use, and says so.
      unreadParams: unreadParams(context.strings).map((item) => ({ param: item.param, value: item.value })),
    }
  }

  const rowOut = (row: RecordRow, tip: PopulationId) => {
    const pending = row.detailsPending === true
    return {
      recordId: row.id,
      url: row.href === null ? null : link(row.href),
      // Counted by the figures; its published record is not in this release: no title, buyer or supplier to say.
      detailsPending: pending,
      title: pending ? null : row.title,
      buyer: pending ? null : row.authority.name,
      supplier: pending ? null : row.supplier.withheld ? { name: null, withheld: true } : { name: row.supplier.name, withheld: false },
      date: row.date,
      valueRon: POPULATIONS[tip].money === 'none' ? null : row.value,
    }
  }

  const readRecords = () => {
    const { query, view } = context
    const url = `${siteUrl}${context.readHref()}`
    if (query.dupa.axis !== 'inregistrari') return { status: 'not-records-view', url, groupedBy: groupParam(query.dupa), question: questionOut() }
    // Pages after the first are a signed-in reader's: never read here.
    if (view.page > 1) return { status: 'later-page-not-returned', url, page: view.page, question: questionOut() }
    if (context.cutoffFailed) return { status: 'error', url, question: questionOut() }
    if (context.period === null) return { status: 'loading', url, question: questionOut() }
    const read = context.readFirstPage()
    if (read.status === 'pending') return { status: 'loading', url, question: questionOut() }
    if (read.status === 'error') return { status: 'error', url, question: questionOut() }
    const { data } = read
    // The page lists nothing: its figures cannot be given for this selection.
    if (data.abstained) return { status: 'abstained', url, question: questionOut() }
    // The comparison year is not a publication boundary. A 2017 direct purchase can still be visible.
    const tip = query.tip
    const contractFloor = tip === 'directe' ? null : context.contractFloor
    const directComparableFromYear = tip === 'directe' ? POPULATIONS.directe.comparableFrom : null
    const source = { name: 'SEAP', dataThrough: context.dataThrough, contractFloor, directComparableFromYear }
    const start = contractFloor ?? `${POPULATIONS[tip].comparableFrom}-01-01`
    const beforeStart = `${context.period.from}-01` < start
    const rows = data.rows.slice(0, RECORDS_PAGE)
    const totalRecords = beforeStart ? null : data.total
    const caveats = [
      ...(beforeStart && tip === 'directe' ? ['before-comparable-direct-purchases'] : []),
      ...(beforeStart && tip !== 'directe' ? [contractFloor === null ? 'publication-start-unknown' : 'before-award-coverage'] : []),
      ...(tip === 'directe' && holdsOldPortal(context.period.from, context.period.to) ? ['early-2018-records-count-products-separately'] : []),
      ...(tip !== 'directe' ? ['joint-award-member-shares-unavailable'] : []),
      ...(data.valueOrderWithheld === true ? ['value-order-withheld-newest-first'] : []),
      // A withheld supplier's code matches no record (D6): an empty list under a supplier is no evidence of none.
      ...(rows.length === 0 && query.filters.furnizor ? ['supplier-scope-empty-may-be-withheld'] : []),
      ...(context.period?.replaced ? ['period-after-data-recent-months-shown'] : []),
      // Refused, expired and unconfirmed purchases are listed too, but for a value range, which keeps the counted ones; how many carry the value is not read here.
      ...(tip === 'directe' && rows.length > 0 && query.valoare === null
        ? [totalRecords === null ? 'records-may-include-refused-or-unconfirmed' : 'total-records-may-include-refused-or-unconfirmed-counted-total-not-given']
        : []),
    ]
    return {
      status: 'ready',
      outcome: rows.length > 0 ? 'records' : beforeStart ? 'coverage-incomplete' : 'none-listed',
      url,
      question: questionOut(),
      source,
      valueBasis: VALUE_BASIS[tip],
      totalRecords,
      rows: rows.map((row) => rowOut(row, tip)),
      // More than this page holds: the next pages are for signed-in visitors on the page.
      // An unknown total is not zero: after a full page there may be more.
      laterPages: data.total === null ? (rows.length < RECORDS_PAGE ? 'none' : 'unknown') : RECORDS_PAGE < Math.min(data.total, RECORDS_WINDOW) ? 'sign-in-required' : 'none',
      // The page is reading this list again (a newer answer may replace it).
      refreshing: read.fetching,
      caveats,
    }
  }

  return [
    {
      name: 'select_procurement_records',
      title: 'Select procurement records',
      description:
        'Sets this page to the SEAP records list of one type (direct purchases, contract awards or framework agreements), by buyer and/or supplier fiscal code, year or months and order, as the page’s own controls do; filters not given are turned off and the list opens on its first page. Returns the new address. Changes only what the page shows.',
      inputSchema: RECORDS_INPUT_SCHEMA,
      execute: async (input) => {
        const selection = parse(ProcurementRecordsInput, input)
        const href = await context.navigate(recordsSearchOf(selection))
        return { status: 'navigated', url: `${siteUrl}${href}`, type: selection.type }
      },
    },
    {
      name: 'get_procurement_records',
      title: 'Procurement records on this page',
      description:
        'Reads page one (up to 25 records): ID, link, title, buyer, supplier (withheld:true: withheld or none recorded), date and valueRon (no framework amount or payment). totalRecords counts records, not purchases made (refused or unconfirmed included), null when unknown or incomplete. Earlier records may appear before comparable coverage. Empty results there mean coverage-incomplete. See caveats. No rows during loading, in not-records-view or on later pages.',
      inputSchema: NO_INPUT_SCHEMA,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return readRecords()
      },
    },
  ]
}
