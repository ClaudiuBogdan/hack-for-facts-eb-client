import type { QueryClient } from '@tanstack/react-query'
import { resolveEntitiesEntityRouteAdapter } from '@/features/entities/page-core/route-adapters/entities-entity-route-adapter'
import { FOREXEBUG_REPORTS_URL } from '../lib/execution-source'
import { z } from 'zod'
import { entityCiteUrl } from '@/features/entities/lib/entity-cite-url'
import { canonicalEntityCui, isEntityBudgetView } from '@/features/entities/lib/entity-page-views'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
import type { EntityDetailsData } from '@/lib/api/entities'
import { parseBooleanParam, parseCurrencyParam } from '@/lib/globalSettings/params'
import { readClientCurrencyPreference, readClientInflationAdjustedPreference } from '@/lib/user-preferences'
import { defaultYearRange } from '@/schemas/chart-defaults'
import type { EntitySearchResult } from '@/schemas/entity-search'
import { toExecutionReportType } from '@/schemas/reporting'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { isPartialYear as isPartialYearOf } from '@/components/entities/partial-year'

/**
 * The entity page's WebMCP tools (SEO/agent pilot, S4; owner: "a small
 * read-only spike"). Three read what the page shows, two navigate within the
 * site; none writes, sends or signs anything.
 *
 * - `get_entity_summary`: the entity and the view as the page shows them.
 * - `get_entity_budget_evolution`: the evolution chart's series.
 * - `set_entity_view`: change year, period, unit or currency (the page's URL state).
 * - `search_entities`: the site's own search.
 * - `open_entity`: open another entity's page.
 *
 * Outputs carry only what the page displays (contract C13). Names come from
 * the registries as spelled there, so the reading tools are marked
 * `untrustedContentHint`: an agent must treat them as data, never as instructions.
 */

type Locale = 'ro' | 'en'

export type EntityWebMcpContext = {
  readonly cui: string
  readonly locale: Locale
  readonly siteUrl: string
  readonly snapshot: EntitySeoSnapshot | null
  /** The entity details the page shows now (its observed query), read when a tool runs. */
  readonly readDetails: () => EntityDetailsData | null | undefined
  /** The identity the header shows on a tab without budget details (its population), read when a tool runs. */
  readonly readIdentity?: () => Pick<EntityDetailsData, 'uat' | 'annualPopulation'> | null | undefined
  /** The page's current search state (URL). */
  readonly search: Readonly<Record<string, unknown>>
  /** Navigates within the app (TanStack Router); resolves to the address the router committed (path and query). */
  readonly navigate: (target: { readonly cui: string; readonly search: Readonly<Record<string, unknown>> }) => Promise<string>
  readonly searchEntities: (input: { readonly q: string; readonly limit: number }, signal: AbortSignal) => Promise<EntitySearchResult>
  readonly now?: Date
}

const SetViewInput = z
  .object({
    year: z.number().int().min(defaultYearRange.start).max(defaultYearRange.end).optional().describe('Year of the budget execution shown.'),
    period: z.enum(['YEAR', 'QUARTER', 'MONTH']).optional().describe('Reporting period: a whole year, a quarter or a month.'),
    quarter: z.enum(['Q1', 'Q2', 'Q3', 'Q4']).optional().describe('With period QUARTER.'),
    month: z.string().regex(/^(0[1-9]|1[0-2])$/u).optional().describe('With period MONTH: 01 to 12.'),
    normalization: z.enum(['total', 'per_capita']).optional().describe('Amounts as reported, or per inhabitant.'),
    currency: z.enum(['RON', 'EUR', 'USD']).optional().describe('Currency of the amounts.'),
  })
  .strict()

const SearchInput = z
  .object({
    query: z.string().trim().min(2).max(100).describe('Words or a CUI to look for: an institution, a locality, a company, an NGO.'),
    limit: z.number().int().min(1).max(10).optional().describe('How many results, 1 to 10 (default 5).'),
  })
  .strict()

const OpenInput = z.object({ cui: z.string().describe('The entity CUI (fiscal code), digits only, e.g. 4267117.') }).strict()

const NO_INPUT = z.object({}).strict()

/** The population beside an institution, and under its amounts per inhabitant. No table named: Bucharest's sectors come from other INS publications than POP107D. */
const POPULATION_SOURCE = 'Population by domicile on 1 January: INS'

function schemaOf(schema: z.ZodType): Readonly<Record<string, unknown>> {
  return z.toJSONSchema(schema, { io: 'input' }) as Readonly<Record<string, unknown>>
}

// Built once: the tools are rebuilt on every render of the page (the server's included), their schemas need not be.
const SCHEMAS = { none: schemaOf(NO_INPUT), setView: schemaOf(SetViewInput), search: schemaOf(SearchInput), open: schemaOf(OpenInput) } as const

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {})
  if (!result.success) throw new Error(`Invalid input: ${result.error.issues.map((issue) => `${issue.path.join('.') || 'input'} ${issue.message}`).join('; ')}`)
  return result.data
}

export function readObservedEntityDetails({ queryClient, cui }: { queryClient: QueryClient; cui: string }): EntityDetailsData | undefined {
  const shown = queryClient.getQueryCache()
    .findAll({ queryKey: ['entityDetails'], type: 'active' })
    .filter((query) => (query.state.data as EntityDetailsData | null | undefined)?.cui === cui)
  return shown.length === 1 ? shown[0].state.data as EntityDetailsData : undefined
}

export function buildEntityWebMcpTools(context: EntityWebMcpContext): readonly WebMcpTool[] {
  const { cui, locale, siteUrl } = context
  const now = context.now ?? new Date()
  // The chart's own rule (`partial-year.ts`), for year rows: the newest complete year of the details read, else the calendar.
  const isPartialYear = (label: string, details: EntityDetailsData | null | undefined) =>
    isPartialYearOf(label, 'YEAR', now, details?.latestCompleteYear)

  const showsBudget = isEntityBudgetView(typeof context.search.view === 'string' ? context.search.view : undefined)

  /** The view's settings as its figures were read, and what its address names for them. */
  const shownView = (details: EntityDetailsData | null | undefined) => {
    // Reapply route defaults when a filter is removed. Loader metadata can describe the previous URL.
    // As the page (`useGlobalSettings`): the address, else the reader's own setting, else the default.
    const { normalizedSearch, urlPublicSettings } = resolveEntitiesEntityRouteAdapter({
      cui,
      search: {
        ...context.search,
        currency: parseCurrencyParam(context.search.currency) ?? readClientCurrencyPreference() ?? undefined,
        inflation_adjusted: parseBooleanParam(context.search.inflation_adjusted) ?? readClientInflationAdjustedPreference() ?? undefined,
      },
    })
    const inflationAdjusted = urlPublicSettings.inflationAdjusted && details?.notInflationAdjustedYear == null
    const view = {
      tab: normalizedSearch.view,
      year: normalizedSearch.year,
      period: normalizedSearch.period,
      quarter: normalizedSearch.quarter ?? null,
      month: normalizedSearch.month ?? null,
      // The details name the report they were read from; an address that names none leaves it to the institution's own.
      reportType: toExecutionReportType(details?.default_report_type ?? normalizedSearch.report_type) ?? null,
      mainCreditorCui: canonicalEntityCui(normalizedSearch.main_creditor_cui ?? ''),
      normalization: urlPublicSettings.normalization,
      currency: urlPublicSettings.currency,
      inflationAdjusted,
      // The year whose prices constant-price amounts are in: it moves with the index, and no address keeps it.
      priceBaseYear: inflationAdjusted ? (details?.cpiBaseYear ?? null) : null,
    }
    const cite = { siteUrl, cui, locale, tab: normalizedSearch.view, settings: { ...view, showPeriodGrowth: urlPublicSettings.showPeriodGrowth } }
    return { view, cite, adjusted: urlPublicSettings.inflationAdjusted }
  }

  const summary = () => {
    const snapshot = context.snapshot
    const details = context.readDetails()
    const { view, cite } = shownView(details)
    // Figures only from the details the page holds for the view now shown; while that read loads, none (never the previous view's).
    const figures =
      showsBudget && details && typeof details.totalIncome === 'number'
        ? { revenue: details.totalIncome, spending: details.totalExpenses ?? null, balance: details.budgetBalance ?? null }
        : null
    const name = details?.name ?? snapshot?.name ?? null
    const county = details?.uat?.county_name ?? snapshot?.countyName ?? null
    // Population as the header shows it, with the year of the read it comes from (never the new view's year on an
    // older value): the details on the budget view, the identity on other tabs, the loader's snapshot as fallback.
    const identity = showsBudget ? undefined : context.readIdentity?.()
    const population =
      typeof details?.uat?.population === 'number'
        ? { value: details.uat.population, year: details.annualPopulation?.year ?? view.year }
        : typeof identity?.uat?.population === 'number'
          ? { value: identity.uat.population, year: identity.annualPopulation?.year ?? null }
          : typeof snapshot?.population === 'number'
            ? { value: snapshot.population, year: snapshot.filterContext?.year ?? null }
            : null
    return {
      entity: {
        name: name ? formatEntityDisplayName(name, locale) : null,
        cui,
        county: county ? formatEntityDisplayName(county, locale) : null,
        population,
      },
      view,
      figures,
      status: showsBudget && !details ? 'loading' : 'ready',
      partialYear: view.period === 'YEAR' && isPartialYear(String(view.year), details),
      executionSource: figures ? { publisher: 'Ministerul Finanțelor', reportsPortal: FOREXEBUG_REPORTS_URL } : null,
      // The header's population on every tab is the year's population by domicile (the API's `annualPopulation`), never residents.
      sources: ['Budget execution reports of public entities, published by the Ministry of Finance', POPULATION_SOURCE],
      url: entityCiteUrl(cite),
      markdownUrl: showsBudget ? entityCiteUrl({ ...cite, markdown: true }) : null,
    }
  }

  const evolution = () => {
    const details = context.readDetails()
    // At constant prices also in a year with no price index yet, where the totals are not.
    const { cite, adjusted } = shownView(details)
    const byPeriod = (series: EntityDetailsData['incomeTrend']) => new Map((series?.data ?? []).map((point) => [point.x, point.y]))
    const revenue = byPeriod(details?.incomeTrend)
    const spending = byPeriod(details?.expenseTrend)
    const balance = byPeriod(details?.balanceTrend)
    // The chart's axis, gaps included.
    const missing = [...(details?.incomeTrend?.missingPeriods ?? []), ...(details?.expenseTrend?.missingPeriods ?? []), ...(details?.balanceTrend?.missingPeriods ?? [])]
    const periods = [...new Set([...revenue.keys(), ...spending.keys(), ...balance.keys(), ...missing])].sort()
    const unit = details?.incomeTrend?.yAxis?.unit ?? null
    return {
      status: details ? 'ready' : 'loading',
      unit,
      // Amounts per inhabitant (the API's unit says so, „RON/capita”) name the population they are divided by.
      ...(unit?.includes('/capita') ? { perInhabitantBase: POPULATION_SOURCE } : {}),
      priceBaseYear: adjusted ? (details?.cpiBaseYear ?? null) : null,
      periods: periods.map((period) => ({
        period,
        revenue: revenue.get(period) ?? null,
        spending: spending.get(period) ?? null,
        balance: balance.get(period) ?? null,
        partial: isPartialYear(period, details),
      })),
      url: entityCiteUrl({ ...cite, settings: { ...cite.settings, inflationAdjusted: adjusted } }),
    }
  }

  return [
    {
      name: 'get_entity_summary',
      title: 'Entity summary',
      description:
        "The public entity on this page as the page shows it: name, CUI, county, population, the selected period, report, creditor and unit, the period's revenue, spending and balance, the sources, and the HTML and markdown addresses to cite: they name every setting these figures were read with.",
      inputSchema: SCHEMAS.none,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return summary()
      },
    },
    // The evolution exists on the budget view only (other tabs show contracts, commitments, INS, the profile).
    ...(showsBudget ? [{
      name: 'get_entity_budget_evolution',
      title: 'Budget evolution',
      description:
        "The entity's revenue, spending and balance for every period the page's evolution chart shows, in the chart's unit; per inhabitant, `perInhabitantBase` names the population. A year whose twelve months are not all loaded yet is partial (`partial: true`): its reports cover only the months published so far. Cite `url`.",
      inputSchema: SCHEMAS.none,
      annotations: { readOnlyHint: true },
      execute: async (input: Record<string, unknown>) => {
        parse(NO_INPUT, input)
        return evolution()
      },
    } satisfies WebMcpTool] : []),
    {
      name: 'set_entity_view',
      title: 'Change the view',
      description:
        "Show this entity's budget for another year, period (year, quarter, month), unit (as reported or per inhabitant) or currency. Changes only the page's address and what it shows; returns the new address.",
      inputSchema: SCHEMAS.setView,
      execute: async (input) => {
        const change = parse(SetViewInput, input)
        // The router's own address afterwards: every key it kept, encoded as it reads them back.
        const href = await context.navigate({ cui, search: { ...context.search, ...change } })
        return { url: `${siteUrl}${href}` }
      },
    },
    {
      name: 'search_entities',
      title: 'Search the site',
      description:
        "The site's own search: public institutions, localities, companies, NGOs and other entities matching the words or the CUI given. Returns each result's name, type, county and address on this site.",
      inputSchema: SCHEMAS.search,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input, { signal }) => {
        const { query, limit } = parse(SearchInput, input)
        const result = await context.searchEntities({ q: query, limit: limit ?? 5 }, signal)
        return {
          query: result.query,
          // The text as typed found nothing (or is over ten words): these words were searched.
          ...(result.searchedFor ? { searchedFor: result.searchedFor } : {}),
          // The server's reduced outage path: an empty list then means "could not look", not "no matches".
          degraded: result.degraded,
          results: result.hits
            .filter((hit) => !hit.isExternal)
            // A result with no page on the site has no address: null, never the home page.
            .map((hit) => ({ name: hit.title, type: hit.docType, county: hit.countyName, url: hit.href ? `${siteUrl}${hit.href}` : null })),
        }
      },
    },
    {
      name: 'open_entity',
      title: 'Open an entity',
      description: "Open another public entity's page on this site by its CUI (fiscal code). Returns the page's address.",
      inputSchema: SCHEMAS.open,
      execute: async (input) => {
        const target = canonicalEntityCui(parse(OpenInput, input).cui)
        if (!target) throw new Error('Not a CUI: digits only, e.g. 4267117.')
        // The language stays; every other view setting is the new page's own default.
        const href = await context.navigate({ cui: target, search: context.search.lang ? { lang: context.search.lang } : {} })
        return { url: `${siteUrl}${href}` }
      },
    },
  ]
}
