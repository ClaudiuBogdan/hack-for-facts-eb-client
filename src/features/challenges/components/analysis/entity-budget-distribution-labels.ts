import type { ChallengeLocale } from '../../types'
import type { ChallengeEntityAnalysisExpenseType, ChallengeEntityAnalysisTreemapDepth } from '../../schemas/challenge-entity-analysis-route-search-schema'
import type { ChallengeEntityAnalysisPageState, ChallengeEntityReportType, ChallengeTreemapAccountCategory } from './challenge-entity-analysis-page'
import { MAP_PREVIEW_MISC_COPY, resolveChallengePageLocale } from './challenge-entity-analysis-copy'
import type { DistributionProps } from './entity-budget-distribution-frame'

export const CHALLENGE_ADMINISTRATIVE_EXPENSE_PATH = ['51', '51.01', '51.01.03'] as const

export function getExpenseTypeLabel(
  locale: ChallengeLocale | undefined,
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
) {
  if (locale === 'en') {
    switch (expenseType) {
      case 'functionare':
        return 'Operations'
      case 'dezvoltare':
        return 'Development'
      default:
        return 'All'
    }
  }

  switch (expenseType) {
    case 'functionare':
      return 'Operațiuni'
    case 'dezvoltare':
      return 'Dezvoltare'
    default:
      return 'Toate'
  }
}

function getTreemapSubtitle(
  locale: ChallengeLocale | undefined,
  pageVariant: 'primarie' | 'entities',
  accountCategory: ChallengeTreemapAccountCategory,
  activePrimary: 'fn' | 'ec',
  reportType: ChallengeEntityReportType,
  normalization: ChallengeEntityAnalysisPageState['normalization'],
  expenseType: ChallengeEntityAnalysisExpenseType | undefined,
  treemapDepth: ChallengeEntityAnalysisTreemapDepth,
) {
  const pageCopy = MAP_PREVIEW_MISC_COPY[resolveChallengePageLocale(locale)]
  const baseDescription =
    accountCategory === 'vn'
      ? activePrimary === 'ec'
        ? pageCopy.revenueSources
        : pageCopy.revenueGrouped
      : activePrimary === 'ec'
        ? pageCopy.spendingUses
        : pageCopy.spendingGrouped
  const nonDefaultFilters: string[] = []

  if (reportType !== 'PRINCIPAL_AGGREGATED') {
    const reportLabel =
      reportType === 'SECONDARY_AGGREGATED'
        ? locale === 'en'
          ? 'secondary creditor'
          : 'ordonator secundar'
        : pageVariant === 'entities'
          ? locale === 'en'
            ? 'entity only'
            : 'doar entitatea'
          : locale === 'en'
            ? 'only city hall'
            : 'doar primăria'
    nonDefaultFilters.push(`${pageCopy.reportLabel}: ${reportLabel}`)
  }

  if (normalization !== 'total') {
    nonDefaultFilters.push(
      `${pageCopy.normalizationFilterLabel}: per capita`,
    )
  }

  if (treemapDepth !== 'chapter') {
    const depthLabel =
      treemapDepth === 'subchapter' ? pageCopy.subchapter : pageCopy.paragraph
    nonDefaultFilters.push(`${pageCopy.detailLevel}: ${depthLabel}`)
  }

  if (accountCategory === 'ch' && expenseType != null) {
    nonDefaultFilters.push(
      `${pageCopy.expenseTypeLabel}: ${getExpenseTypeLabel(locale, expenseType)}`,
    )
  }

  const parts: string[] = [baseDescription, ...nonDefaultFilters]

  return parts.join(' · ')
}

export function budgetHeading(props: DistributionProps, activePrimary: 'fn' | 'ec') {
  const { state, languageQuery, pageVariant, selectedReportType } = props
  const pageCopy = MAP_PREVIEW_MISC_COPY[resolveChallengePageLocale(languageQuery)]
  return {
    title: state.treemapAccountCategory === 'vn' ? pageCopy.revenueDistribution : pageCopy.spendingDistribution,
    subtitle: getTreemapSubtitle(languageQuery, pageVariant, state.treemapAccountCategory, activePrimary,
      selectedReportType, state.normalization, state.expenseType, state.treemapDepth),
  }
}
