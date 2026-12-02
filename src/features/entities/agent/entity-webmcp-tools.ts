import { z } from 'zod'
import { canonicalEntityCui, isEntityBudgetView } from '@/features/entities/lib/entity-page-views'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
import type { EntityDetailsData } from '@/lib/api/entities'
import { defaultYearRange } from '@/schemas/chart-defaults'
import type { EntitySearchResult } from '@/schemas/entity-search'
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

const NAVIGATION_SEARCH_KEYS = ['year', 'period', 'quarter', 'month', 'normalization', 'currency'] as const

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

function entityUrl({ siteUrl, cui, search, locale, markdown = false }: { siteUrl: string; cui: string; search?: Readonly<Record<string, unknown>>; locale: Locale; markdown?: boolean }): string {
  const params = new URLSearchParams()
  // The page's address names its tab; the markdown exists for the budget view only.
  if (!markdown && typeof search?.view === 'string' && search.view !== 'main-info') params.set('view', search.view)
  for (const key of NAVIGATION_SEARCH_KEYS) {
    const value = search?.[key]
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  if (locale === 'en') params.set('lang', 'en')
  const query = params.toString()
  return `${siteUrl}/entities/${encodeURIComponent(cui)}${markdown ? '.md' : ''}${query ? `?${query}` : ''}`
}

export function buildEntityWebMcpTools(context: EntityWebMcpContext): readonly WebMcpTool[] {
  const { cui, locale, siteUrl } = context
  const now = context.now ?? new Date()
  // The chart's own rule (`partial-year.ts`), for year rows: the newest complete year of the details read, else the calendar.
  const isPartialYear = (label: string, details: EntityDetailsData | null | undefined) =>
    isPartialYearOf(label, 'YEAR', now, details?.latestCompleteYear)

  const showsBudget = isEntityBudgetView(typeof context.search.view === 'string' ? context.search.view : undefined)

  const summary = () => {
    const snapshot = context.snapshot
    // What the page shows now: its observed details (they follow a currency or year change), the loader's snapshot as fallback.
    const details = context.readDetails()
    const base = snapshot?.filterContext
    const pick = <T,>(key: string, fallback: T): T => (context.search[key] === undefined ? fallback : (context.search[key] as T))
    const view = base
      ? {
          // The tab the page shows (main-info is the budget view).
          tab: typeof context.search.view === 'string' ? context.search.view : 'main-info',
          year: pick('year', base.year),
          period: pick('period', base.period),
          quarter: pick('quarter', base.quarter ?? null),
          month: pick('month', base.month ?? null),
          normalization: pick('normalization', base.normalization),
          currency: pick('currency', base.currency),
          // A year with no price index yet shows its nominal figures (`notInflationAdjustedYear`).
          inflationAdjusted: pick('inflation_adjusted', base.inflationAdjusted) && details?.notInflationAdjustedYear == null,
        }
      : null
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
        ? { value: details.uat.population, year: details.annualPopulation?.year ?? view?.year ?? null }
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
      partialYear: view ? view.period === 'YEAR' && isPartialYear(String(view.year), details) : false,
      sources: ['Budget execution reports of public entities, published by the Ministry of Finance', 'Population: INS'],
      url: entityUrl({ siteUrl, cui, search: context.search, locale }),
      markdownUrl: showsBudget ? entityUrl({ siteUrl, cui, search: context.search, locale, markdown: true }) : null,
    }
  }

  const evolution = () => {
    const details = context.readDetails()
    const byPeriod = (series: EntityDetailsData['incomeTrend']) => new Map((series?.data ?? []).map((point) => [point.x, point.y]))
    const revenue = byPeriod(details?.incomeTrend)
    const spending = byPeriod(details?.expenseTrend)
    const balance = byPeriod(details?.balanceTrend)
    // The chart's axis, gaps included.
    const missing = [...(details?.incomeTrend?.missingPeriods ?? []), ...(details?.expenseTrend?.missingPeriods ?? []), ...(details?.balanceTrend?.missingPeriods ?? [])]
    const periods = [...new Set([...revenue.keys(), ...spending.keys(), ...balance.keys(), ...missing])].sort()
    return {
      status: details ? 'ready' : 'loading',
      unit: details?.incomeTrend?.yAxis?.unit ?? null,
      periods: periods.map((period) => ({
        period,
        revenue: revenue.get(period) ?? null,
        spending: spending.get(period) ?? null,
        balance: balance.get(period) ?? null,
        partial: isPartialYear(period, details),
      })),
    }
  }

  return [
    {
      name: 'get_entity_summary',
      title: 'Entity summary',
      description:
        "The public entity on this page as the page shows it: name, CUI, county, population, the selected year, period and unit, the year's revenue, spending and balance, the sources, and the page's HTML and markdown addresses.",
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
        "The entity's revenue, spending and balance for every period the page's evolution chart shows, in the chart's unit. A year whose twelve months are not all loaded yet is partial (`partial: true`): its reports cover only the months published so far.",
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
