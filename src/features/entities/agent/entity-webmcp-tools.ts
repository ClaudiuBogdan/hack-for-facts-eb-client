import { z } from 'zod'
import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'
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
  /** The entity details as the page holds them now (the query cache), read when a tool runs. */
  readonly readDetails: () => EntityDetailsData | null | undefined
  /** The page's current search state (URL). */
  readonly search: Readonly<Record<string, unknown>>
  /** Navigates within the app (TanStack Router) and resolves once the URL changed. */
  readonly navigate: (target: { readonly cui: string; readonly search: Readonly<Record<string, unknown>> }) => Promise<void>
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

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {})
  if (!result.success) throw new Error(`Invalid input: ${result.error.issues.map((issue) => `${issue.path.join('.') || 'input'} ${issue.message}`).join('; ')}`)
  return result.data
}

function entityUrl({ siteUrl, cui, search, locale, markdown = false }: { siteUrl: string; cui: string; search?: Readonly<Record<string, unknown>>; locale: Locale; markdown?: boolean }): string {
  const params = new URLSearchParams()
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
  // The chart's own rule (`partial-year.ts`), for year rows.
  const isPartialYear = (label: string) => isPartialYearOf(label, 'YEAR', now)

  const summary = () => {
    const snapshot = context.snapshot
    const view = snapshot?.filterContext
    const figures =
      snapshot && typeof snapshot.totalIncome === 'number'
        ? { revenue: snapshot.totalIncome, spending: snapshot.totalExpenses ?? null, balance: snapshot.budgetBalance ?? null }
        : null
    return {
      entity: {
        name: snapshot?.name ? formatEntityDisplayName(snapshot.name, locale) : null,
        cui,
        county: snapshot?.countyName ? formatEntityDisplayName(snapshot.countyName, locale) : null,
        population: typeof snapshot?.population === 'number' ? { value: snapshot.population, year: context.readDetails()?.annualPopulation?.year ?? view?.year ?? null } : null,
      },
      view: view
        ? { year: view.year, period: view.period, quarter: view.quarter ?? null, month: view.month ?? null, normalization: view.normalization, currency: view.currency, inflationAdjusted: view.inflationAdjusted }
        : null,
      figures,
      partialYear: view ? view.period === 'YEAR' && isPartialYear(String(view.year)) : false,
      sources: ['Budget execution reports of public entities, published by the Ministry of Finance', 'Population: INS'],
      url: entityUrl({ siteUrl, cui, search: context.search, locale }),
      markdownUrl: entityUrl({ siteUrl, cui, search: context.search, locale, markdown: true }),
    }
  }

  const evolution = () => {
    const details = context.readDetails()
    const byPeriod = (series: EntityDetailsData['incomeTrend']) => new Map((series?.data ?? []).map((point) => [point.x, point.y]))
    const revenue = byPeriod(details?.incomeTrend)
    const spending = byPeriod(details?.expenseTrend)
    const balance = byPeriod(details?.balanceTrend)
    const periods = [...new Set([...revenue.keys(), ...spending.keys(), ...balance.keys()])].sort()
    return {
      unit: details?.incomeTrend?.yAxis?.unit ?? null,
      periods: periods.map((period) => ({
        period,
        revenue: revenue.get(period) ?? null,
        spending: spending.get(period) ?? null,
        balance: balance.get(period) ?? null,
        partial: isPartialYear(period),
      })),
    }
  }

  return [
    {
      name: 'get_entity_summary',
      title: 'Entity summary',
      description:
        "The public entity on this page as the page shows it: name, CUI, county, population, the selected year, period and unit, the year's revenue, spending and balance, the sources, and the page's HTML and markdown addresses.",
      inputSchema: schemaOf(NO_INPUT),
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async () => summary(),
    },
    {
      name: 'get_entity_budget_evolution',
      title: 'Budget evolution',
      description:
        "The entity's revenue, spending and balance for every period the page's evolution chart shows, in the chart's unit. The current calendar year is partial: its reports cover only the months published so far.",
      inputSchema: schemaOf(NO_INPUT),
      annotations: { readOnlyHint: true },
      execute: async () => evolution(),
    },
    {
      name: 'set_entity_view',
      title: 'Change the view',
      description:
        "Show this entity's budget for another year, period (year, quarter, month), unit (as reported or per inhabitant) or currency. Changes only the page's address and what it shows; returns the new address.",
      inputSchema: schemaOf(SetViewInput),
      execute: async (input) => {
        const change = parse(SetViewInput, input)
        const search = { ...context.search, ...change }
        await context.navigate({ cui, search })
        return { url: entityUrl({ siteUrl, cui, search, locale }) }
      },
    },
    {
      name: 'search_entities',
      title: 'Search the site',
      description:
        "The site's own search: public institutions, localities, companies, NGOs and other entities matching the words or the CUI given. Returns each result's name, type, county and address on this site.",
      inputSchema: schemaOf(SearchInput),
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
            .map((hit) => ({ name: hit.title, type: hit.docType, county: hit.countyName, url: `${siteUrl}${hit.href}` })),
        }
      },
    },
    {
      name: 'open_entity',
      title: 'Open an entity',
      description: "Open another public entity's page on this site by its CUI (fiscal code). Returns the page's address.",
      inputSchema: schemaOf(OpenInput),
      execute: async (input) => {
        const target = canonicalEntityCui(parse(OpenInput, input).cui)
        if (!target) throw new Error('Not a CUI: digits only, e.g. 4267117.')
        // The language stays; every other view setting is the new page's own default.
        await context.navigate({ cui: target, search: context.search.lang ? { lang: context.search.lang } : {} })
        return { url: entityUrl({ siteUrl, cui: target, locale }) }
      },
    },
  ]
}
