import { FOREXEBUG_REPORTS_URL } from '../lib/execution-source'
import { msg } from '@lingui/core/macro'
import type { QueryClient } from '@tanstack/react-query'
import { COURT_COSTS_LAW_ACT, resolveEntityExplainerParagraph } from '@/features/challenges/components/analysis/challenge-entity-analysis-explainer-copy'
import { entityCiteUrl } from '@/features/entities/lib/entity-cite-url'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { isEntityBudgetView } from '@/features/entities/lib/entity-page-views'
import { isPartialYear as isPartialYearOf } from '@/components/entities/partial-year'
import type { EntityPageExecutionContext } from '@/features/entities/page-core/types'
import type { EntitySeoSnapshot } from '@/features/entities/seo/entity-share-seo'
import type { EntityDetailsData } from '@/lib/api/entities'
import { entityDetailsQueryOptions, entityExecutionLineItemsQueryOptions } from '@/lib/hooks/useEntityDetails'
import { getClassificationName } from '@/lib/classifications'
import { populationTerritory } from '@/lib/entity-population'
import { populationSourceLink } from '@/lib/population-methodology'
import { functionalChapterOf } from '@/lib/functional-chapter'
import { challengeEntitySubordinateRankingQueryOptions } from '@/features/challenges/components/analysis/challenge-entity-analysis-queries'
import { translatorFor } from '@/lib/i18n'
import type { SeoLocale } from '@/lib/page-head'
import { cell, mdText, mdUrl } from '@/lib/markdown-text'

/**
 * `/entities/$cui` for agents, in markdown (owner's D3, 2026-11-28: each data
 * page writes its own markdown from its own data; no HTML converter).
 *
 * Written from what the route's loader already read (its SEO snapshot and the
 * entity details in the query cache, the reads the HTML render uses), with no
 * React render, plus the markdown-only sections `loadEntityMarkdownExtras` reads
 * for this request alone (owner's D2). It prints only what the page
 * shows (C13): the name, county, population and CUI of the header, the KPI
 * cards, the financial evolution chart's series as a table, the explainer's
 * paragraph, and the sources. A year whose twelve months are not all loaded yet
 * is marked partial: the reports cover only the months published so far.
 */

export type EntityMarkdownLoaderData = {
  readonly entityPageBootstrap: {
    readonly executionContext: Pick<EntityPageExecutionContext, 'effectiveReportType' | 'reportType' | 'activeView'>
    readonly exactQueryInputs: {
      readonly entityDetails: Parameters<typeof entityDetailsQueryOptions>[0]
      readonly entityExecutionLineItems?: Parameters<typeof entityExecutionLineItemsQueryOptions>[0]
    }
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
  /** The sections read for markdown only (owner's D2, 2026-11-28): see `loadEntityMarkdownExtras`. */
  readonly extras?: EntityMarkdownExtras
  readonly now?: Date
}

type ExtraSection<T, Total = number> = { readonly status: 'ready'; readonly items: readonly T[]; readonly total: Total } | { readonly status: 'unavailable' }

export type EntityMarkdownExtras = {
  readonly chapters?: ExtraSection<{ readonly code: string; readonly name: string; readonly amount: number }>
  /** Their total is null when the read was cut and does not say how many there are. */
  readonly subordinates?: ExtraSection<{ readonly cui: string; readonly name: string; readonly amount: number | null }, number | null>
}

const EXTRAS_LIMIT = 10
const EXTRAS_TIMEOUT_MS = 2_500

/** The read's answer, or null once `ms` have passed (then `onTimeout` cancels it: nothing keeps fetching after the response). */
function within<T>(promise: Promise<T>, ms: number, onTimeout: () => void): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      onTimeout()
      resolve(null)
    }, ms)
    if (typeof timer === 'object' && 'unref' in timer) timer.unref()
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        clearTimeout(timer)
        resolve(null)
      },
    )
  })
}

/**
 * The entity's top spending chapters and subordinate institutions, read only
 * for a markdown request (owner's D2, 2026-11-28: on the server for every page
 * view they would cost ~100 ms; for agents they are worth it). The same reads
 * and query keys the page makes in the browser, each under its own deadline:
 * a section that misses it says so, never "none".
 */
export async function loadEntityMarkdownExtras({
  loaderData,
  queryClient,
}: {
  readonly loaderData: EntityMarkdownLoaderData
  readonly queryClient: Pick<QueryClient, 'fetchQuery' | 'cancelQueries' | 'getQueryData'>
}): Promise<EntityMarkdownExtras> {
  const { exactQueryInputs, loaderPayload } = loaderData.entityPageBootstrap
  const snapshot = loaderPayload.entitySeoSnapshot
  if (!snapshot.name || !hasEntityMarkdown(loaderData)) return {}
  const details = exactQueryInputs.entityDetails
  // As the page: a year with no price index yet (the details say so) is read nominal.
  const nominalYear = queryClient.getQueryData<EntityDetailsData | null>(entityDetailsQueryOptions(details).queryKey)?.notInflationAdjustedYear ?? null
  const inflationAdjusted = Boolean(details.inflation_adjusted) && nominalYear === null
  const lineItemsInputs = exactQueryInputs.entityExecutionLineItems
  const lineItemsOptions = lineItemsInputs ? entityExecutionLineItemsQueryOptions({ ...lineItemsInputs, inflation_adjusted: Boolean(lineItemsInputs.inflation_adjusted) && nominalYear === null }) : null
  // The page ranks the entity's own subordinates (by its CUI), never a creditor's.
  const rankingOptions = challengeEntitySubordinateRankingQueryOptions({
    entityCui: snapshot.cui,
    reportPeriod: details.reportPeriod,
    normalizationOptions: { currency: details.currency, inflation_adjusted: inflationAdjusted },
  })
  const cancel = (queryKey: readonly unknown[]) => () => void queryClient.cancelQueries({ queryKey, exact: true })
  const [lineItems, ranking] = await Promise.all([
    lineItemsOptions ? within(queryClient.fetchQuery(lineItemsOptions), EXTRAS_TIMEOUT_MS, cancel(lineItemsOptions.queryKey)) : Promise.resolve(undefined),
    within(queryClient.fetchQuery(rankingOptions), EXTRAS_TIMEOUT_MS, cancel(rankingOptions.queryKey)),
  ])

  try {
    return summariseExtras(lineItems, ranking, details.normalization)
  } catch {
    return { chapters: { status: 'unavailable' }, subordinates: { status: 'unavailable' } }
  }
}

function summariseExtras(
  lineItems: Awaited<ReturnType<NonNullable<ReturnType<typeof entityExecutionLineItemsQueryOptions>['queryFn']>>> | null | undefined,
  ranking: Awaited<ReturnType<NonNullable<ReturnType<typeof challengeEntitySubordinateRankingQueryOptions>['queryFn']>>> | null,
  normalization: string | undefined,
): EntityMarkdownExtras {
  let chapters: EntityMarkdownExtras['chapters']
  if (lineItems === null) chapters = { status: 'unavailable' }
  else if (lineItems) {
    const byChapter = new Map<string, number>()
    for (const item of lineItems.nodes) {
      // The page's own grouping (useFinancialData): unclassified lines are no chapter.
      const code = functionalChapterOf(item.functionalClassification?.functional_code)
      if (item.account_category !== 'ch' || !code) continue
      byChapter.set(code, (byChapter.get(code) ?? 0) + item.amount)
    }
    const all = [...byChapter.entries()].filter(([, amount]) => amount !== 0).sort((a, b) => b[1] - a[1])
    chapters = {
      status: 'ready',
      total: all.length,
      items: all.slice(0, EXTRAS_LIMIT).map(([code, amount]) => ({ code, name: getClassificationName(code) ?? code, amount })),
    }
  }
  const subordinates: EntityMarkdownExtras['subordinates'] =
    ranking === null
      ? { status: 'unavailable' }
      : {
          status: 'ready',
          total: ranking.pageInfo.totalCount,
          // The amount the page shows: per inhabitant in a per-capita view (unknown when the population is), else the total.
          items: ranking.nodes.slice(0, EXTRAS_LIMIT).map((node) => ({
            cui: node.entity_cui,
            name: node.entity_name,
            amount: (normalization ?? 'total').startsWith('per_capita') ? node.per_capita_amount : (node.total_amount ?? node.amount),
          })),
        }
  return { ...(chapters ? { chapters } : {}), subordinates }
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
  const numberLocale = locale === 'en' ? 'en-GB' : 'ro-RO'
  const { entitySeoSnapshot: snapshot } = loaderData.entityPageBootstrap.loaderPayload
  const details = queryClient.getQueryData<EntityDetailsData | null>(
    entityDetailsQueryOptions(loaderData.entityPageBootstrap.exactQueryInputs.entityDetails).queryKey,
  )
  const { year, period, normalization, currency, inflationAdjusted, quarter, month } = snapshot.filterContext
  // Every address is built from the CUI and the re-encoded query, never from the raw request.
  const path = `/entities/${encodeURIComponent(snapshot.cui)}`
  const t = translatorFor(locale, path)
  const htmlUrl = `${siteUrl}${path}${search}`
  /** This view's own query with one setting changed, or taken out: a link that drops the report type opens another total. */
  const queryWith = (key: string, value: string | null) => {
    const query = new URLSearchParams(search)
    if (locale === 'en') query.set('lang', 'en')
    if (value === null) query.delete(key)
    else query.set(key, value)
    return query.size > 0 ? `?${query.toString()}` : ''
  }
  const frontMatter = (url: string, extra: readonly string[] = []) => [
    '---',
    `title: ${JSON.stringify(head.title ?? `CUI ${snapshot.cui}`)}`,
    `description: ${JSON.stringify(head.description ?? '')}`,
    `url: ${JSON.stringify(url)}`,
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
    return [...frontMatter(htmlUrl), `# CUI ${mdText(snapshot.cui)}`, '', t._(msg`Datele acestei entități nu au putut fi citite acum. Încercați din nou peste câteva secunde.`), ''].join('\n')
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
  // The chart's own rule (`partial-year.ts`), for year rows: the data's newest complete year, else the calendar.
  const isPartialYear = (label: string) => isPartialYearOf(label, 'YEAR', now, details?.latestCompleteYear)
  const yearLabel = (label: string) => (isPartialYear(label) ? t._(msg`${label} (parțial)`) : label)
  const periodLabel =
    period === 'QUARTER' && quarter ? `${quarter} ${year}` : period === 'MONTH' && month ? `${month}.${year}` : yearLabel(String(year))
  // Per inhabitant the base is named where the figure is: the population by domicile (INS POP107D, linked under the sources), not residents.
  const unitLine = (constantPrices: boolean) => perCapita
    ? constantPrices
      ? t._(msg`Sume în ${currency} pe locuitor (populația după domiciliu), la prețuri constante.`)
      : t._(msg`Sume în ${currency} pe locuitor (populația după domiciliu), la prețuri curente.`)
    : constantPrices
      ? t._(msg`Sume în ${currency}, la prețuri constante.`)
      : t._(msg`Sume în ${currency}, la prețuri curente.`)
  // A year with no price index yet (`notInflationAdjustedYear`): its figures are nominal, the evolution stays real without it.
  const notAdjustedYear = inflationAdjusted ? details?.notInflationAdjustedYear ?? null : null
  const unadjustedNote = (year: number) => t._(msg`${year} nu este ajustat la inflație: indicele pentru ${year} nu este publicat încă.`)
  const unit = unitLine(inflationAdjusted && notAdjustedYear === null)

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

  const execution = loaderData.entityPageBootstrap.executionContext
  const requestedType = execution.effectiveReportType ?? execution.reportType
  const reportType = requestedType === 'DETAILED' || requestedType === 'SECONDARY_AGGREGATED' ? requestedType : 'PRINCIPAL_AGGREGATED'
  // What this answer's figures were read with. Its `url` names all of it, also what the address asked for left open.
  const read = { ...snapshot.filterContext, reportType, inflationAdjusted: inflationAdjusted && notAdjustedYear === null }
  const citeUrl = (settings: typeof read) => entityCiteUrl({ siteUrl, cui: snapshot.cui, settings, locale })
  // The totals are at current prices and the evolution at constant ones: one address cannot open both.
  const evolutionApart = notAdjustedYear !== null && income.size + expenses.size > 0
  const lines = [
    ...frontMatter(citeUrl(read), [
      `period: ${JSON.stringify(periodLabel)}`,
      `currency: ${currency}`,
      `normalization: ${normalization}`,
      `report_type: ${reportType}`,
      ...(evolutionApart ? [`evolution_url: ${JSON.stringify(citeUrl({ ...read, inflationAdjusted: true }))}`] : []),
      // The year whose prices constant-price amounts are in: it moves with the index, and no address keeps it.
      ...((read.inflationAdjusted || evolutionApart) && details?.cpiBaseYear ? [`price_base_year: ${details.cpiBaseYear}`] : []),
    ]),
    `# ${name}`,
    '',
    header.join(' · '),
    '',
    `## ${t._(msg`Execuția bugetară ${periodLabel}`)}`,
    '',
  ]

  const court = details?.courtCostsCounterpart
  if (court) {
    // The page's own sentences (`CourtCodesLine`), with the same names for what is filled in: one text for both.
    const code = court.cui
    const name = mdText(formatEntityDisplayName(court.name, locale))
    const language = locale === 'en' ? '?lang=en' : ''
    const law = `[${t._(msg`Legea 304/2022`)}](${siteUrl}/legislation/acts/${COURT_COSTS_LAW_ACT}${language})`
    const other = `[${t._(msg`${name}, cod fiscal ${code}`)}](${siteUrl}/entities/${encodeURIComponent(code)}.md${language})`
    lines.push(
      court.holds === 'STAFF_COSTS'
        ? t._(msg`Din 2023, cheltuielile de personal ale instanței și cele legate de ele sunt cuprinse în bugetul Înaltei Curți de Casație și Justiție (${law}, art. 142). Le găsiți la ${other}.`)
        : t._(msg`Aici sunt, din 2023, cheltuielile de personal ale instanței și cele legate de ele, cuprinse în bugetul Înaltei Curți de Casație și Justiție. Celelalte cheltuieli și achizițiile sunt la ${other}.`),
      '',
    )
  }

  if (hasFigures || income.size > 0 || expenses.size > 0 || balance.size > 0) {
    lines.push(
      resolveEntityExplainerParagraph({
        locale,
        reportType,
        // No blanket adjustment claim when the year's figures are nominal (the lines above say which are real).
        inflationAdjusted: inflationAdjusted && notAdjustedYear === null,
        copyVariant: (reportType === 'DETAILED' ? snapshot.ownReportType : reportType) === 'SECONDARY_AGGREGATED' ? 'secondary-creditor' : details?.is_uat ? 'city-hall' : 'entity',
      }),
      '',
    )
  }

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
      // The note stays with the totals it explains (a month or quarter view has no real evolution to carry it).
      ...(notAdjustedYear === null ? [] : [unadjustedNote(notAdjustedYear), '']),
    )
  }

  // The chart's own axis: the periods with data and the ones it marks missing (a gap, not a jump).
  const missing = [...(details?.incomeTrend?.missingPeriods ?? []), ...(details?.expenseTrend?.missingPeriods ?? []), ...(details?.balanceTrend?.missingPeriods ?? [])]
  const periods = [...new Set([...income.keys(), ...expenses.keys(), ...balance.keys(), ...missing])].sort()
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
    else if (!hasFigures || notAdjustedYear !== null) lines.push(unitLine(inflationAdjusted), '')
  }

  // A chapter the site's list names has a page of its own; one it does not goes by its number, as its name does.
  const codeLink = ({ code, name }: { readonly code: string; readonly name: string }) =>
    name === code ? code : `[${code}](${siteUrl}/classifications/functional/${encodeURIComponent(code)}${locale === 'en' ? '?lang=en' : ''})`
  const extras = input.extras
  if (extras?.chapters && (extras.chapters.status === 'unavailable' || extras.chapters.items.length > 0)) {
    lines.push(`## ${t._(msg`Cheltuieli pe capitole funcționale`)}`, '')
    if (extras.chapters.status === 'unavailable') {
      lines.push(t._(msg`Cheltuielile pe capitole nu au putut fi citite acum; pagina le arată.`), '')
    } else if (extras.chapters.items.length > 0) {
      const shown = extras.chapters.items.length
      const total = extras.chapters.total
      lines.push(
        ...(total > shown ? [t._(msg`Primele ${shown} din ${total} capitole, după sumă.`), ''] : []),
        `| ${t._(msg`Capitol`)} | ${t._(msg`Cod`)} | ${labels.expenses} |`,
        '|---|---|---:|',
        ...extras.chapters.items.map((chapter) => `| ${mdText(chapter.name)} | ${codeLink(chapter)} | ${cell(money(chapter.amount))} |`),
        '',
      )
    }
  }
  if (extras?.subordinates && (extras.subordinates.status === 'unavailable' || extras.subordinates.items.length > 0)) {
    lines.push(`## ${t._(msg`Instituții subordonate`)}`, '')
    if (extras.subordinates.status === 'unavailable') {
      lines.push(t._(msg`Instituțiile subordonate nu au putut fi citite acum; pagina le arată.`), '')
    } else {
      const shown = extras.subordinates.items.length
      const total = extras.subordinates.total
      // As each amount was read: the institution's own report under this one. Without an amount per inhabitant, its total (the page does the same).
      const subordinateUrl = (item: (typeof extras.subordinates.items)[number]) =>
        entityCiteUrl({
          siteUrl,
          cui: item.cui,
          settings: { ...read, reportType: 'DETAILED', mainCreditorCui: snapshot.cui, normalization: item.amount === null ? 'total' : normalization, showPeriodGrowth: false },
          locale,
          markdown: true,
        })
      lines.push(
        // The ranking serves its first few institutions and no total: always said to be the top of the list.
        total !== null && total > shown ? t._(msg`Primele ${shown} din ${total} instituții, după cheltuielile raportate.`) : t._(msg`Primele ${shown} instituții, după cheltuielile raportate; pagina are lista completă.`),
        '',
        `| ${t._(msg`Instituție`)} | CUI | ${labels.expenses} |`,
        '|---|---|---:|',
        ...extras.subordinates.items.map(
          (item) => `| [${mdText(formatEntityDisplayName(item.name, locale))}](${subordinateUrl(item)}) | ${mdText(item.cui)} | ${cell(money(item.amount))} |`,
        ),
        '',
      )
    }
  }

  const populationSourceUrl = details?.annualPopulation?.metadata?.sourceUrl
  // Our dataset page, another INS table's TEMPO page, or the name alone: never INS's matrix API (owner, 5 Dec 2026).
  const populationLink = populationSourceUrl ? populationSourceLink(populationSourceUrl, populationTerritory(details?.uat), locale) : null
  const populationSource = populationLink ? mdUrl(populationLink.external ? populationLink.href : `${siteUrl}${populationLink.href}`) : null
  const sources = [
    ...(hasFigures || periods.length > 0 ? [`- ${t._(msg`Execuțiile bugetare raportate de entitățile publice, publicate de Ministerul Finanțelor.`)} [${t._(msg`Portalul de rapoarte Forexebug`)}](${FOREXEBUG_REPORTS_URL})`] : []),
    ...(typeof snapshot.population === 'number'
      ? [populationSource ? `- [${t._(msg`Populația, INS`)}](${populationSource})` : `- ${t._(msg`Populația, INS`)}`]
      : []),
  ]
  if (sources.length > 0) lines.push(`## ${t._(msg`Surse`)}`, '', ...sources, '')
  lines.push(
    `## ${t._(msg`Alte forme ale paginii`)}`,
    '',
    `- [${t._(msg`Pagina (HTML)`)}](${htmlUrl})`,
    `- [${locale === 'en' ? 'Română' : 'English'}](${siteUrl}${path}${queryWith('lang', locale === 'en' ? null : 'en')})`,
    ...(period === 'YEAR' && periods.length > 1
      ? [`- ${t._(msg`Alți ani`)}: ${periods.slice(-5).map((label) => `[${label}](${siteUrl}${path}.md${queryWith('year', label)})`).join(', ')}`]
      : []),
    `- [${t._(msg`Parametrii adresei`)}](${siteUrl}/ai/entities-parameters.json)`,
    `- [${t._(msg`Ghidul site-ului pentru agenți`)}](${siteUrl}/llms.txt)`,
    '',
  )

  return lines.join('\n')
}
