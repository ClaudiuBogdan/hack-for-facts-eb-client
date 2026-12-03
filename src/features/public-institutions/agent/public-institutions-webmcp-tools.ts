import { z } from 'zod'
import { isAuthRequired } from '@/lib/api/auth-required'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { DEFAULT_SELECTED_YEAR, defaultYearRange } from '@/schemas/chart-defaults'
import type { AnalyticsFilterType } from '@/schemas/charts'
import type { EntityAnalyticsConnection } from '@/schemas/entity-analytics'
import type { Coverage } from '../hooks/use-public-institutions-page'
import { entityLinkSearch, entityLinkUrl } from '../lib/public-institutions-entity-link'
import { placeName } from '../lib/public-institutions-format'
import { DETAILED_REPORT, PRINCIPAL_REPORT, yearPeriod, type Selection } from '../lib/public-institutions-selection'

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
  readonly ranking: { readonly data: EntityAnalyticsConnection | undefined; readonly error: unknown; readonly isError: boolean }
  /** The API's refusal of the later page asked: the page shows the first one in its place. */
  readonly rankingRefusal: unknown
}

export type PublicInstitutionsWebMcpContext = {
  readonly locale: Locale
  readonly siteUrl: string
  /** The page's state when a tool runs. */
  readonly readPage: () => PublicInstitutionsToolsPage
  /** The page's address now (path and query, as the router holds it). */
  readonly readHref: () => string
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

/**
 * Why an institution's own page need not show a row's amount. Always: that page reads its own reports (its
 * default report type) and the whole budget. Named when the selection says so: a category or other filter, a
 * reporting basis other than the principal officers', a period that is not one year, % of GDP.
 */
function entityPageDifferences(page: PublicInstitutionsToolsPage): string[] {
  const { selection } = page
  return [
    ...(page.topic || page.chips.length > 0 ? ['filtered-selection: the ranking counts only the chosen category, place or other filter; the page shows the whole budget'] : []),
    ...(page.reports !== 'principal' ? [`reporting-basis: the ranking reads ${page.reports} reports; the page reads its own default`] : []),
    ...(selection.year == null ? ['period: the ranking is not one year; the page opens on its default year'] : []),
    ...(selection.measure === 'other' ? ['unit: the ranking is % of GDP; the page opens in its default unit'] : []),
  ]
}

const SOURCES = ['Monthly budget execution reports published by ANAF', 'Population: INS'] as const

export function buildPublicInstitutionsWebMcpTools(context: PublicInstitutionsWebMcpContext): readonly WebMcpTool[] {
  const { locale, siteUrl } = context

  const ranking = () => {
    const page = context.readPage()
    const { selection } = page
    const status = statusOf(page.ranking)
    const nodes = status === 'ready' ? (page.ranking.data?.nodes ?? []) : []
    // A page past the first is a signed-in visitor's: never answered with its rows, whoever is looking at it.
    const gated = selection.page > 1
    const shown = gated ? [] : nodes.slice(0, ROW_LIMIT)
    const perCapita = selection.measure === 'per_capita'
    const money = selection.measure !== 'other'
    // The link the row's name is on: the institution's page, keeping the language, the year and per inhabitant where that page has them.
    const link = entityLinkSearch(selection, page.filter)
    const first = (selection.page - 1) * selection.pageSize + 1
    return {
      status,
      headline: page.sentence,
      selection: {
        side: page.income ? 'income' : 'expenses',
        period: { label: page.periodLabel || null, year: selection.year },
        measure: selection.measure,
        unit: page.unit,
        currency: money ? page.currency : null,
        inflationAdjusted: money ? selection.filter.inflation_adjusted === true : false,
        reports: page.reports,
        // Per inhabitant the API ranks the territorial executives only, whatever the address says.
        scope: perCapita ? 'localities and counties (territorial executives) only' : 'every institution the reports name',
        otherFilters: page.chips.map((chip) => chip.text),
        sortBy: selection.sortBy,
        sortOrder: selection.sortOrder,
        page: selection.page,
        pageSize: selection.pageSize,
      },
      // A later page the API refused: the page, and these rows, are the first page.
      laterPageRefused: page.rankingRefusal != null,
      coverage: coverageOf(page.coverage),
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
        entityPageUrl: entityLinkUrl({ siteUrl, cui: row.entity_cui, search: link, locale }),
      })),
      // What `entityPageUrl` opens with, and why its figures need not equal the ranking's amounts.
      entityPages: {
        opensWith: {
          year: link.year ?? (selection.year === DEFAULT_SELECTED_YEAR ? selection.year : null),
          perInhabitant: link.normalization === 'per_capita',
          currency: link.currency ?? null,
          language: locale,
        },
        amountsMayDiffer: entityPageDifferences(page),
        note: 'The institution page shows its own budget execution from its own reports; it is not this ranking’s amount.',
      },
      sources: perCapita ? [...SOURCES] : [SOURCES[0]],
      url: `${siteUrl}${context.readHref()}`,
    }
  }

  return [
    {
      name: 'get_institutions_ranking',
      title: 'Public institutions ranking',
      description:
        'The public-institutions ranking on this page: the selection (expenses or income, period, unit, reports, order), how far the year’s reports reach (a partial year covers the months reported), and up to 25 rows of the first page, with each institution’s page. A later page is for signed-in visitors: its rows are not returned. An institution’s page need not show the ranking’s amount.',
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
        'Rank public institutions by expenses or income, for another year, in total or per inhabitant, by principal or detailed reports, or in another order, as the page’s own controls do. Changes only the page’s address and goes back to its first page; returns the new address.',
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
        return { url: `${siteUrl}${href}` }
      },
    },
  ]
}
