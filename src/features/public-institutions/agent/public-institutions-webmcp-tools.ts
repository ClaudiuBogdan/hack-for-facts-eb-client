import { z } from 'zod'
import { isAuthRequired } from '@/lib/api/auth-required'
import { entityRankingFilter } from '@/lib/api/entity-analytics'
import { entityCiteUrl, type EntityFigureSettings } from '@/features/entities/lib/entity-cite-url'
import { ensureReportPeriod } from '@/lib/filterUtils'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { defaultYearRange } from '@/schemas/chart-defaults'
import type { AnalyticsFilterType } from '@/schemas/charts'
import type { EntityAnalyticsConnection } from '@/schemas/entity-analytics'
import type { Coverage } from '../hooks/use-public-institutions-page'
import { entityCitationSettings } from '../lib/public-institutions-entity-link'
import { placeName } from '../lib/public-institutions-format'
import { holdsTypedText, isPeriod, isRankingColumn } from '../lib/public-institutions-typed-text'
import { DETAILED_REPORT, PRINCIPAL_REPORT, rankingRead, yearPeriod, type Selection } from '../lib/public-institutions-selection'
import { addsEveryInstitution } from '../lib/public-institutions-text'

/**
 * `/public-institutions`' WebMCP tools: the ranking the page shows, and the
 * choices its head offers. One reads, one changes the page's address; none
 * writes, sends or signs anything, and none reads anything the page has not
 * read (no second fetch: the rows are the page's own query).
 *
 * - `get_institutions_ranking`: the selection, how far its year's reports
 *   reach, and up to `ROW_LIMIT` of the rows on screen.
 * - `set_institutions_view`: expenses or income, the year, total or per
 *   inhabitant, principal or detailed reports, the order — the head's own
 *   controls, through the same address keys, back to the first page.
 *
 * The addresses the ranking is answered with are for citing: each names every
 * setting that decided what it shows (`rankingCitationUrl` here,
 * `entityCiteUrl` for a row's institution), so it opens the same
 * figures for another reader, whose own currency and prices would otherwise
 * fill in, and after a default has moved. What an address cannot carry is in
 * words beside it (`urlCannotCarry`, `coverage`, `readAt`).
 *
 * What the amounts cover is in words too: every institution's expenses can hold
 * the transfers between budgets twice (`transfersCountedTwice`, by the page's own
 * rule), and the sources name the population an amount per inhabitant is divided by.
 *
 * Bounds, the tool's own (the address's `pageSize` is any number the route
 * parses): at most `ROW_LIMIT` rows, marked `truncated` when the page shows
 * more; no ranked rows at all from a page past the first, which is a signed-in
 * visitor's (owner, 1 December 2026), even when one is on screen. The first
 * page the site shows in place of a later one asked (an anonymous deep link)
 * is the first page and is read. Paging and the CSV file stay the page's own
 * controls. Names come from the registries as spelled there: the reader is
 * `untrustedContentHint`.
 */

type Locale = 'ro' | 'en'

/** The most rows one answer carries: the page's default page size. */
export const ROW_LIMIT = 25

/** What the tools read of the page's state (`usePublicInstitutionsPage`), the ranking's own query included. */
export type PublicInstitutionsToolsPage = {
  readonly selection: Selection
  /** The address's own filter, before the reader's preferences. */
  readonly filter: AnalyticsFilterType
  readonly currency: string
  readonly unit: string
  readonly income: boolean
  readonly reports: 'principal' | 'secondary' | 'detailed'
  readonly periodLabel: string
  readonly sentence: string
  /** The headline's topic (a budget category, a place…), when the selection has one. */
  readonly topic: { readonly text: string } | null
  readonly chips: readonly { readonly text: string }[]
  readonly coverage: Coverage | null
  /** `dataUpdatedAt`: when the rows were read (the query's own time), in milliseconds. */
  readonly ranking: { readonly data: EntityAnalyticsConnection | undefined; readonly error: unknown; readonly isError: boolean; readonly dataUpdatedAt?: number }
  /** The API's refusal of the later page asked: the page shows the first one in its place. */
  readonly rankingRefusal: unknown
}

export type PublicInstitutionsWebMcpContext = {
  readonly locale: Locale
  readonly siteUrl: string
  /** The page's state when a tool runs. */
  readonly readPage: () => PublicInstitutionsToolsPage
  /** Changes the page's address as its own controls do; resolves to the address the router committed. */
  readonly navigate: (update: (previous: Readonly<Record<string, unknown>>) => Record<string, unknown>) => Promise<string>
}

const SORT_COLUMNS = ['total_amount', 'per_capita_amount', 'entity_name', 'population'] as const
/** Columns the page shows per inhabitant only. */
const PER_CAPITA_COLUMNS: ReadonlySet<string> = new Set(['per_capita_amount', 'population'])

const NO_INPUT = z.object({}).strict()
const SetViewInput = z
  .object({
    side: z.enum(['expenses', 'income']).optional().describe('Rank by expenses or by income.'),
    year: z.number().int().min(defaultYearRange.start).max(defaultYearRange.end).optional().describe('The year ranked.'),
    measure: z.enum(['total', 'per_capita']).optional().describe('Amounts in total, or per inhabitant (localities and counties only).'),
    reports: z
      .enum(['principal', 'detailed'])
      .optional()
      .describe('principal: each principal authorising officer with its subordinate institutions together; detailed: each institution on its own report.'),
    sortBy: z.enum(SORT_COLUMNS).optional().describe('The column the list is ordered by; per_capita_amount and population with measure per_capita only.'),
    sortOrder: z.enum(['asc', 'desc']).optional().describe('Largest first (desc) or smallest first (asc).'),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, { message: 'name at least one choice' })

const SCHEMAS = {
  none: z.toJSONSchema(NO_INPUT, { io: 'input' }) as Readonly<Record<string, unknown>>,
  setView: z.toJSONSchema(SetViewInput, { io: 'input' }) as Readonly<Record<string, unknown>>,
} as const

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {})
  if (!result.success) throw new Error(`Invalid input: ${result.error.issues.map((issue) => `${issue.path.join('.') || 'input'} ${issue.message}`).join('; ')}`)
  return result.data
}

/** The API cannot answer this selection (a year without CPI for real prices, a population it lacks): the page says so, and so does the tool. */
function isUnavailable(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === 'SERVICE_UNAVAILABLE')
}

type RankingStatus = 'loading' | 'ready' | 'unavailable' | 'sign-in-required' | 'error'

function statusOf(ranking: PublicInstitutionsToolsPage['ranking']): RankingStatus {
  if (ranking.isError) return isUnavailable(ranking.error) ? 'unavailable' : isAuthRequired(ranking.error) ? 'sign-in-required' : 'error'
  return ranking.data ? 'ready' : 'loading'
}

/** How far the year's reports reach, as the page's head and source line say it; null for a span of years or months. */
function coverageOf(coverage: Coverage | null) {
  if (!coverage) return null
  if (coverage.status === 'partial') return { year: coverage.year, status: 'partial' as const, lastMonth: coverage.lastMonth, note: 'the year is not whole: amounts cover only the months reported so far' }
  return { year: coverage.year, status: coverage.status }
}

/** The filter's keys that a row's link names too, and `reporting_years`, which no request sends. Any other chooses institutions, or a part of their budget. */
const CARRIED_BY_LINK: ReadonlySet<string> = new Set(['report_period', 'reporting_years', 'account_category', 'report_type', 'main_creditor_cui', 'normalization', 'currency', 'inflation_adjusted', 'show_period_growth'])

/**
 * Why an institution's own page need not show a row's amount, as the row's link opens it. Always: that page reads
 * the institution's own reports (the kind the ranking read) and its whole budget. Named when the selection says
 * so: a category or other filter, a period that is not one year the page reads, % of GDP.
 */
function entityPageDifferences(page: PublicInstitutionsToolsPage, link: EntityFigureSettings): string[] {
  const { selection } = page
  const filtered = Object.entries(selection.filter).some(([key, value]) => !CARRIED_BY_LINK.has(key) && value !== undefined && !(Array.isArray(value) && value.length === 0))
  const prices = link.inflationAdjusted ? ' (in nominal amounts, and marked so there, if that year has no price index yet)' : ''
  return [
    ...(page.topic || page.chips.length > 0 || filtered ? ['filtered-selection: the ranking counts only the chosen category, place or other filter; the page shows the whole budget'] : []),
    ...(link.year !== selection.year ? [`period: the ranking is not one year the page reads; the link opens on the year ${link.year}, which may still be running${prices}`] : []),
    ...(selection.measure === 'other' ? ['unit: the ranking is % of GDP; the link opens in total amounts, in the currency and prices `opensWith` names'] : []),
  ]
}

/**
 * The ranking's own address for citing: what `/public-institutions` reads (`filter`, `sortBy`, `sortOrder`,
 * `page`, `pageSize`), with every value the rows were read with written out, whatever the page's address names.
 * The filter is the one the ranking's request sends (`rankingRead`, `entityRankingFilter`), after the reader's
 * currency and prices, the euro aliases, the default kind of reports and the period the read falls back to; its settings come first, then
 * the filters that chose the rows, by name, so the order of the keys in the page's address changes nothing.
 * Nothing else is taken from the page's address. Written with the router's own writer, which is how the nested
 * `filter` is read back.
 */
function rankingCitationUrl({ siteUrl, selection, locale }: { readonly siteUrl: string; readonly selection: Selection; readonly locale: Locale }): string {
  const asked = entityRankingFilter(rankingRead(selection).filter)
  const { report_period: _period, account_category, report_type, normalization, currency, inflation_adjusted, ...chosen } = asked
  const filter = {
    report_period: ensureReportPeriod(asked),
    account_category,
    report_type,
    normalization: normalization ?? 'total',
    currency,
    inflation_adjusted: inflation_adjusted === true,
    ...Object.fromEntries(Object.entries(chosen).sort(([a], [b]) => (a < b ? -1 : 1))),
  }
  const search = {
    filter,
    sortBy: selection.sortBy,
    sortOrder: selection.sortOrder,
    page: selection.page,
    pageSize: selection.pageSize,
    ...(locale === 'en' ? { lang: 'en' } : {}),
  }
  return `${siteUrl}/public-institutions${stringifyAppSearch(search)}`
}

/**
 * What the cited address cannot carry, in words: the data's own date (a period still being reported gains months;
 * a span of years or months is never read for how far it reaches), and who may open a page past the first.
 */
function addressLimits(page: PublicInstitutionsToolsPage, typed: boolean): string[] {
  return [
    ...(typed ? ['typed-text: the page’s address holds a text someone typed (a search, or a value where a code or a column belongs), which no answer repeats, so there is no address to cite for this list; without that text the page can list other rows'] : []),
    ...(page.coverage?.status !== 'complete'
      ? ['data-date: this period’s reports are not known to be whole; the address shows what has arrived by the day it is opened, the amounts here are as read at `readAt`']
      : []),
    ...(page.selection.page > 1 ? ['later-page: a page past the first opens for signed-in visitors; other visitors are shown the first page'] : []),
  ]
}

// No table named: Bucharest's sectors come from other INS publications than POP107D.
const SOURCES = ['Monthly budget execution reports published by ANAF', 'Population by domicile on 1 January: INS'] as const

/**
 * Beside the amounts of every institution (`addsEveryInstitution`, the page's rule): what a sum of them can count
 * twice, and where spending without transfers is, for the selection's year where it has one. Never one total taken
 * from the other as the amount counted twice: the consolidated budget is another source.
 */
function transfersNote(address: string): string {
  return `Added up, these amounts are not what the state spent: money that one public budget passes to another (economic titles 51.01 and 51.02) can be in them twice, when it is sent and when it is spent. What the state spent is at ${address} (the general consolidated budget), another source: never subtract one from the other to find what was counted twice.`
}

/** The national budget's page for the year shown (`an`), in the reader's language; its bare address opens on the last whole year. */
function nationalBudgetUrl({ siteUrl, year, locale }: { readonly siteUrl: string; readonly year: number | null; readonly locale: Locale }): string {
  const search = new URLSearchParams({ ...(year == null ? {} : { an: String(year) }), ...(locale === 'en' ? { lang: 'en' } : {}) }).toString()
  return `${siteUrl}/national-budget${search ? `?${search}` : ''}`
}

export function buildPublicInstitutionsWebMcpTools(context: PublicInstitutionsWebMcpContext): readonly WebMcpTool[] {
  const { locale, siteUrl } = context

  const ranking = () => {
    const page = context.readPage()
    const { selection } = page
    const status = statusOf(page.ranking)
    const typed = holdsTypedText(selection)
    const namesPeriod = isPeriod(selection.filter.report_period)
    const nodes = status === 'ready' ? (page.ranking.data?.nodes ?? []) : []
    // A page past the first is a signed-in visitor's: never answered with its rows, whoever is looking at it.
    const gated = selection.page > 1
    const shown = gated ? [] : nodes.slice(0, ROW_LIMIT)
    const perCapita = selection.measure === 'per_capita'
    const money = selection.measure !== 'other'
    // Each row's institution page, with every setting named (the link a person clicks on the page stays as it is).
    const link = entityCitationSettings(selection)
    const first = (selection.page - 1) * selection.pageSize + 1
    return {
      status,
      headline: typed ? null : page.sentence,
      selection: {
        side: page.income ? 'income' : 'expenses',
        period: namesPeriod ? { label: page.periodLabel || null, year: selection.year } : { label: null, year: null },
        measure: selection.measure,
        unit: page.unit,
        currency: money ? page.currency : null,
        inflationAdjusted: money ? selection.filter.inflation_adjusted === true : false,
        reports: page.reports,
        // Per inhabitant the API ranks the territorial executives only, whatever the address says.
        scope: perCapita ? 'localities and counties (territorial executives) only' : 'every institution the reports name',
        otherFilters: typed ? [] : page.chips.map((chip) => chip.text),
        sortBy: isRankingColumn(selection.sortBy) ? selection.sortBy : null,
        sortOrder: selection.sortOrder,
        page: typed ? null : selection.page,
        pageSize: typed ? null : selection.pageSize,
      },
      // A later page the API refused: the page, and these rows, are the first page.
      laterPageRefused: page.rankingRefusal != null,
      coverage: namesPeriod ? coverageOf(page.coverage) : null,
      totalCount: status === 'ready' ? (page.ranking.data?.pageInfo.totalCount ?? null) : null,
      rowsOnScreen: nodes.length,
      truncated: !gated && nodes.length > ROW_LIMIT,
      rowsWithheld: gated ? 'This page of the ranking is for signed-in visitors: its rows are not returned. The first page can be read.' : null,
      rows: shown.map((row, index) => ({
        rank: first + index,
        name: row.entity_name,
        cui: row.entity_cui,
        county: row.county_name ? placeName(row.county_name, locale) : null,
        // The ranking's amounts; a figure the API has none for is null, never zero.
        ...(perCapita ? { population: row.population ?? null, perCapitaAmount: row.per_capita_amount } : {}),
        totalAmount: row.total_amount,
        entityPageUrl: entityCiteUrl({ siteUrl, cui: row.entity_cui, settings: link, locale }),
      })),
      // What `entityPageUrl` opens with, and why its figures need not equal the ranking's amounts.
      entityPages: {
        opensWith: {
          year: link.year,
          period: link.period,
          reportType: link.reportType,
          perInhabitant: link.normalization === 'per_capita',
          currency: link.currency,
          inflationAdjusted: link.inflationAdjusted,
          language: locale,
        },
        amountsMayDiffer: entityPageDifferences(page, link),
        note: 'The institution page shows its own budget execution from its own reports; it is not this ranking’s amount.',
      },
      // Beside rows only. The year only where the answer names one (never a text typed in the period's place).
      // Null says only that this is not a total of every institution (one institution, a place, a category, a selection
      // without transfers, income, per inhabitant, % of GDP): such a sum was not checked, and can hold transfers twice too.
      transfersCountedTwice: shown.length > 0 && addsEveryInstitution(selection.filter) ? transfersNote(nationalBudgetUrl({ siteUrl, year: namesPeriod ? selection.year : null, locale })) : null,
      sources: perCapita ? [...SOURCES] : [SOURCES[0]],
      // The address to cite, never the page's own: that one leaves settings to the reader and to defaults.
      url: typed ? null : rankingCitationUrl({ siteUrl, selection, locale }),
      urlCannotCarry: addressLimits(page, typed),
      readAt: status === 'ready' && page.ranking.dataUpdatedAt ? new Date(page.ranking.dataUpdatedAt).toISOString() : null,
    }
  }

  return [
    {
      name: 'get_institutions_ranking',
      title: 'Public institutions ranking',
      description:
        'This page’s ranking: the selection (expenses or income, period, unit, reports, order), how far the year’s reports reach (a partial year: the months reported), and up to 25 rows of the first page, each with its institution page, which need not show the ranking’s amount. A later page (signed-in visitors) returns no rows. A sum of rows can count transfers between budgets twice (`transfersCountedTwice`; null: not checked). Cite `url`: it names every setting of the rows or is null (`urlCannotCarry`).',
      inputSchema: SCHEMAS.none,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return ranking()
      },
    },
    {
      name: 'set_institutions_view',
      title: 'Change the ranking',
      description:
        'Rank public institutions by expenses or income, for another year, in total or per inhabitant, by principal or detailed reports, or in another order, as the page’s own controls do. Changes only the page’s address and goes back to its first page; returns the new address, or null when it holds typed text.',
      inputSchema: SCHEMAS.setView,
      execute: async (input) => {
        const { side, year, measure, reports, sortBy, sortOrder } = parse(SetViewInput, input)
        const page = context.readPage()
        const nextMeasure = measure ?? page.selection.measure
        if (sortBy && PER_CAPITA_COLUMNS.has(sortBy) && nextMeasure !== 'per_capita') throw new Error(`Invalid input: sortBy ${sortBy} needs measure per_capita.`)
        // The head's own writes (`setFilter`): one key each, merged into the address's filter.
        const partial: Partial<AnalyticsFilterType> = {
          ...(side ? { account_category: side === 'income' ? ('vn' as const) : ('ch' as const) } : {}),
          ...(year !== undefined ? { report_period: yearPeriod(year, year) } : {}),
          ...(measure ? { normalization: measure } : {}),
          ...(reports ? { report_type: (reports === 'detailed' ? DETAILED_REPORT : PRINCIPAL_REPORT) as AnalyticsFilterType['report_type'] } : {}),
        }
        const href = await context.navigate((previous) => ({
          ...previous,
          filter: { ...page.filter, ...partial },
          ...(sortBy ? { sortBy } : {}),
          ...(sortOrder ? { sortOrder } : {}),
          // A new question starts on the first page, as a new filter does on the page.
          page: 1,
        }))
        // The ranking's own keys alone: the page's address can hold more than the ranking reads.
        const { filter, sortBy: by, sortOrder: order, page: shown, pageSize } = parseAppSearch(new URL(href, siteUrl).search)
        const url = `${siteUrl}/public-institutions${stringifyAppSearch({ filter, sortBy: by, sortOrder: order, page: shown, pageSize, lang: locale === 'en' ? 'en' : undefined })}`
        return { url: holdsTypedText(page.selection) ? null : url }
      },
    },
  ]
}
