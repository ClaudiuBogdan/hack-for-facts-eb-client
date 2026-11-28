import { msg } from '@lingui/core/macro'
import type { QueryClient } from '@tanstack/react-query'
import { resolveEntityExplainerParagraph } from '@/features/challenges/components/analysis/challenge-entity-analysis-explainer-copy'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { isEntityBudgetView } from '@/features/entities/lib/entity-page-views'
import type { EntityPageExecutionContext } from '@/features/entities/page-core/types'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
import type { EntityDetailsData } from '@/lib/api/entities'
import { entityDetailsQueryOptions } from '@/lib/hooks/useEntityDetails'
import { translatorFor } from '@/lib/i18n'
import { localizedPageUrl, type SeoLocale } from '@/lib/page-head'

/**
 * `/entities/$cui` for agents, in markdown (owner's D3, 2026-11-28: each data
 * page writes its own markdown from its own data; no HTML converter).
 *
 * Written from what the route's loader already read: its SEO snapshot and the
 * entity details in the query cache, the same reads the HTML render uses, so it
 * costs no extra request and no React render. It prints only what the page
 * shows (C13): the name, county, population and CUI of the header, the KPI
 * cards, the financial evolution chart's series as a table, the explainer's
 * paragraph, and the sources. The current calendar year is marked partial: the
 * reports cover only the months published so far.
 */

export type EntityMarkdownLoaderData = {
  readonly entityPageBootstrap: {
    readonly executionContext: Pick<EntityPageExecutionContext, 'effectiveReportType' | 'reportType' | 'activeView'>
    readonly exactQueryInputs: { readonly entityDetails: Parameters<typeof entityDetailsQueryOptions>[0] }
    readonly loaderPayload: { readonly entitySeoSnapshot: EntitySeoSnapshot }
  }
  readonly ssrBootstrapStatus?: string
}

export type EntityMarkdownInput = {
  readonly loaderData: EntityMarkdownLoaderData
  readonly queryClient: Pick<QueryClient, 'getQueryData'>
  /** The page's head, as the route computed it for this request. */
  readonly head: { readonly title?: string; readonly description?: string; readonly canonical?: string }
  readonly locale: SeoLocale
  readonly siteUrl: string
  /**
   * This view's query, already re-encoded by the caller (`?year=2023`), or
   * empty: a variant has no canonical of its own, so its own address is named.
   */
  readonly search: string
  readonly now?: Date
}

/** A table cell: no pipes or line breaks from the data can break the row. */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

/** Text from the data (a name, a county): inert in markdown, whatever characters it holds. */
function mdText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]<>|#]/g, '\\$&')
}

/** A link target from the data: http(s) only, with nothing that could end the link early. */
function mdUrl(url: string): string | null {
  if (!/^https?:\/\//iu.test(url)) return null
  return url.replace(/[\s()<>[\]`]/gu, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`)
}

/** Whether this view has a markdown form: the budget view only (contracts, commitments, INS and profile answer in HTML). */
export function hasEntityMarkdown(loaderData: EntityMarkdownLoaderData): boolean {
  return isEntityBudgetView(loaderData.entityPageBootstrap.executionContext.activeView)
}

function seriesByPeriod(series: EntityDetailsData['incomeTrend']): Map<string, number> {
  return new Map((series?.data ?? []).map((point) => [point.x, point.y]))
}

export function renderEntityMarkdown(input: EntityMarkdownInput): string {
  const { loaderData, queryClient, head, locale, siteUrl, search } = input
  const now = input.now ?? new Date()
  const t = translatorFor(locale)
  const numberLocale = locale === 'en' ? 'en-GB' : 'ro-RO'
  const { entitySeoSnapshot: snapshot } = loaderData.entityPageBootstrap.loaderPayload
  const details = queryClient.getQueryData<EntityDetailsData | null>(
    entityDetailsQueryOptions(loaderData.entityPageBootstrap.exactQueryInputs.entityDetails).queryKey,
  )
  const { year, period, normalization, currency, inflationAdjusted, quarter, month } = snapshot.filterContext
  // Every address is built from the CUI and the re-encoded query, never from the raw request.
  const path = `/entities/${encodeURIComponent(snapshot.cui)}`
  const htmlUrl = `${siteUrl}${path}${search}`
  const frontMatter = (extra: readonly string[] = []) => [
    '---',
    `title: ${JSON.stringify(head.title ?? `CUI ${snapshot.cui}`)}`,
    `description: ${JSON.stringify(head.description ?? '')}`,
    `url: ${JSON.stringify(htmlUrl)}`,
    ...(head.canonical ? [`canonical: ${JSON.stringify(head.canonical)}`] : []),
    `language: ${locale}`,
    `cui: ${JSON.stringify(snapshot.cui)}`,
    ...extra,
    `retrieved: ${now.toISOString()}`,
    '---',
    '',
  ]

  // Past the SSR deadline the loader has no entity: say so, never a nameless page.
  if (!snapshot.name || loaderData.ssrBootstrapStatus === 'timed-out') {
    return [...frontMatter(), `# CUI ${mdText(snapshot.cui)}`, '', t._(msg`Datele acestei entități nu au putut fi citite acum. Încercați din nou peste câteva secunde.`), ''].join('\n')
  }

  const name = mdText(formatEntityDisplayName(snapshot.name, locale))
  const county = snapshot.countyName ? mdText(formatEntityDisplayName(snapshot.countyName, locale)) : null
  const perCapita = normalization.startsWith('per_capita')
  const money = (value: number | undefined | null) =>
    typeof value === 'number'
      ? new Intl.NumberFormat(numberLocale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value)
      : '—'
  const percent = (value: number | undefined | null) =>
    typeof value === 'number' ? `${value > 0 ? '+' : ''}${new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 2 }).format(value)} %` : '—'
  // With `show_period_growth` the API sends each trend point as the growth on the previous period, in %.
  const growthSeries = details?.incomeTrend?.yAxis?.unit === '%'
  const trendValue = growthSeries ? percent : money
  const isPartialYear = (label: string) => /^\d{4}$/u.test(label) && Number(label) >= now.getUTCFullYear()
  const yearLabel = (label: string) => (isPartialYear(label) ? t._(msg`${label} (parțial)`) : label)
  const periodLabel =
    period === 'QUARTER' && quarter ? `${quarter} ${year}` : period === 'MONTH' && month ? `${month}.${year}` : yearLabel(String(year))
  const unit = perCapita
    ? inflationAdjusted
      ? t._(msg`Sume în ${currency} pe locuitor, la prețuri constante.`)
      : t._(msg`Sume în ${currency} pe locuitor, la prețuri curente.`)
    : inflationAdjusted
      ? t._(msg`Sume în ${currency}, la prețuri constante.`)
      : t._(msg`Sume în ${currency}, la prețuri curente.`)

  // The population as the header badge gives it: its own year, and where the INS value comes from an earlier year or is provisional.
  const annual = details?.annualPopulation ?? null
  const sourceMeta = annual?.metadata
  const sourceYear = sourceMeta
    ? sourceMeta.sourceYearMin === sourceMeta.sourceYearMax ? String(sourceMeta.sourceYearMin) : `${sourceMeta.sourceYearMin}–${sourceMeta.sourceYearMax}`
    : ''
  const populationNotes = [
    annual?.year ?? year,
    sourceMeta && sourceMeta.carriedCount > 0 ? t._(msg`valoare din ${sourceYear}`) : null,
    annual?.metadata && annual.metadata.provisionalCount > 0 ? t._(msg`provizoriu`) : null,
  ].filter((note) => note !== null && note !== undefined)
  const header = [
    county ? `${t._(msg`Județ`)}: ${county}` : null,
    typeof snapshot.population === 'number'
      ? `${t._(msg`Populație`)}: ${new Intl.NumberFormat(numberLocale).format(snapshot.population)} (${populationNotes.join(', ')})`
      : null,
    `CUI: ${mdText(snapshot.cui)}`,
  ].filter(Boolean)

  const income = seriesByPeriod(details?.incomeTrend)
  const expenses = seriesByPeriod(details?.expenseTrend)
  const balance = seriesByPeriod(details?.balanceTrend)
  const hasFigures = typeof snapshot.totalIncome === 'number' && typeof snapshot.totalExpenses === 'number' && typeof snapshot.budgetBalance === 'number'
  const labels = {
    income: t._(msg`Venituri`),
    expenses: t._(msg`Cheltuieli`),
    balance: t._(msg`Venituri − cheltuieli`),
  }

  const lines = [
    ...frontMatter([`period: ${JSON.stringify(periodLabel)}`, `currency: ${currency}`, `normalization: ${normalization}`]),
    `# ${name}`,
    '',
    header.join(' · '),
    '',
    `## ${t._(msg`Execuția bugetară ${periodLabel}`)}`,
    '',
  ]

  if (!hasFigures) {
    lines.push(t._(msg`Nu există date de execuție bugetară pentru această perioadă.`), '')
  } else {
    // The KPI cards' change is year on year: shown for a year view only. A growth series already is that change.
    const change = (series: Map<string, number>) => {
      // A partial year against a whole one is no change at all.
      if (isPartialYear(String(year))) return '—'
      const current = series.get(String(year))
      if (growthSeries) return percent(current)
      const previous = series.get(String(year - 1))
      if (current === undefined || previous === undefined || previous === 0) return '—'
      return percent(((current - previous) / Math.abs(previous)) * 100)
    }
    const yearView = period === 'YEAR'
    lines.push(
      yearView ? `| ${t._(msg`Indicator`)} | ${t._(msg`Valoare`)} | ${t._(msg`Față de anul anterior`)} |` : `| ${t._(msg`Indicator`)} | ${t._(msg`Valoare`)} |`,
      yearView ? '|---|---:|---:|' : '|---|---:|',
      ...([
        [labels.income, snapshot.totalIncome, income],
        [labels.expenses, snapshot.totalExpenses, expenses],
        [labels.balance, snapshot.budgetBalance, balance],
      ] as const).map(([label, value, series]) => (yearView ? `| ${label} | ${cell(money(value))} | ${change(series)} |` : `| ${label} | ${cell(money(value))} |`)),
      '',
      unit,
      '',
    )
  }

  const periods = [...new Set([...income.keys(), ...expenses.keys(), ...balance.keys()])].sort()
  if (periods.length > 0) {
    const first = periods[0]
    const last = periods[periods.length - 1]
    lines.push(
      `## ${t._(msg`Evoluție ${first}–${last}`)}`,
      '',
      `| ${t._(msg`Perioadă`)} | ${labels.income} | ${labels.expenses} | ${labels.balance} |`,
      '|---|---:|---:|---:|',
      ...periods.map((label) => `| ${cell(yearLabel(label))} | ${cell(trendValue(income.get(label)))} | ${cell(trendValue(expenses.get(label)))} | ${cell(trendValue(balance.get(label)))} |`),
      '',
    )
    if (growthSeries) lines.push(t._(msg`Valorile evoluției sunt creșterea față de perioada anterioară, în %.`), '')
    else if (!hasFigures) lines.push(unit, '')
  }

  const reportType = loaderData.entityPageBootstrap.executionContext.effectiveReportType ?? loaderData.entityPageBootstrap.executionContext.reportType
  if (hasFigures || periods.length > 0) {
    lines.push(
      resolveEntityExplainerParagraph({
        locale,
        reportType: reportType === 'DETAILED' || reportType === 'SECONDARY_AGGREGATED' ? reportType : 'PRINCIPAL_AGGREGATED',
        inflationAdjusted,
        copyVariant: details?.is_uat ? 'city-hall' : 'entity',
      }),
      '',
    )
  }

  const populationSourceUrl = details?.annualPopulation?.metadata?.sourceUrl
  const populationSource = populationSourceUrl ? mdUrl(populationSourceUrl) : null
  const sources = [
    ...(hasFigures || periods.length > 0 ? [`- ${t._(msg`Execuțiile bugetare raportate de entitățile publice, publicate de Ministerul Finanțelor.`)}`] : []),
    ...(typeof snapshot.population === 'number'
      ? [populationSource ? `- [${t._(msg`Populația, INS`)}](${populationSource})` : `- ${t._(msg`Populația, INS`)}`]
      : []),
  ]
  if (sources.length > 0) lines.push(`## ${t._(msg`Surse`)}`, '', ...sources, '')
  lines.push(
    `## ${t._(msg`Alte forme ale paginii`)}`,
    '',
    `- [${t._(msg`Pagina (HTML)`)}](${htmlUrl})`,
    `- [${locale === 'en' ? 'Română' : 'English'}](${localizedPageUrl({ siteUrl, path, locale: locale === 'en' ? 'ro' : 'en' })})`,
    ...(period === 'YEAR' && periods.length > 1
      ? [`- ${t._(msg`Alți ani`)}: ${periods.slice(-5).map((label) => `[${label}](${siteUrl}${path}.md?year=${encodeURIComponent(label)}${locale === 'en' ? '&lang=en' : ''})`).join(', ')}`]
      : []),
    `- [${t._(msg`Parametrii adresei`)}](${siteUrl}/ai/entities-parameters.json)`,
    `- [${t._(msg`Ghidul site-ului pentru agenți`)}](${siteUrl}/llms.txt)`,
    '',
  )

  return lines.join('\n')
}
