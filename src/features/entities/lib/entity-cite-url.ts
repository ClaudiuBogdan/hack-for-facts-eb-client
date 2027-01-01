import { stringifyAppSearch } from '@/lib/router-search-codec'
import { canonicalEntityCui } from './entity-page-views'

/** The settings an entity's figures were read with: after defaults, older names, the reader's own settings and fallbacks. */
export type EntityFigureSettings = {
  readonly year: number
  readonly period: string
  readonly quarter?: string | null
  readonly month?: string | null
  readonly reportType: string | null
  readonly mainCreditorCui?: string | null
  readonly normalization: string
  readonly currency: string
  readonly inflationAdjusted: boolean
  readonly showPeriodGrowth?: boolean
}

/**
 * The address to cite for an entity's figures. It names every setting that decided them, a default one too
 * (`inflation_adjusted=false`): what it leaves open, the page fills in with the reader's own setting or a default that
 * changes. Always the same keys in the same order, written as the router writes them, so one view has one address.
 * It takes nothing else from the current address. Ordinary links and the canonical stay bare.
 */
export function entityCiteUrl({
  siteUrl,
  cui,
  settings,
  locale,
  markdown = false,
  tab = 'main-info',
}: {
  readonly siteUrl: string
  readonly cui: string
  readonly settings: EntityFigureSettings
  readonly locale: 'ro' | 'en'
  readonly markdown?: boolean
  /** The page's tab; the markdown exists for the budget view only. */
  readonly tab?: string
}): string {
  const query = stringifyAppSearch({
    view: tab === 'main-info' ? undefined : tab,
    year: settings.year,
    period: settings.period,
    quarter: settings.quarter ?? undefined,
    month: settings.month ?? undefined,
    report_type: settings.reportType ?? undefined,
    main_creditor_cui: canonicalEntityCui(settings.mainCreditorCui ?? '') ?? undefined,
    normalization: settings.normalization,
    currency: settings.currency,
    inflation_adjusted: settings.inflationAdjusted,
    show_period_growth: settings.showPeriodGrowth || undefined,
    lang: locale === 'en' ? 'en' : undefined,
  })
  return `${siteUrl}/entities/${encodeURIComponent(cui)}${markdown ? '.md' : ''}${query}`
}
