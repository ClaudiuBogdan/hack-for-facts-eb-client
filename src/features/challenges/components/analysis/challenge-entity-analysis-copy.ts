import type { ChallengeLocale } from '../../types'
import type { ChallengeEntityMapPreviewKey } from './challenge-entity-public-maps'

const MAP_PREVIEW_LABELS = {
  ro: {
    expenses: 'Cheltuieli',
    income: 'Venituri',
    balance: 'Balanță bugetară',
    'local-taxes': 'Taxe și impozite locale',
  },
  en: {
    expenses: 'Expenses',
    income: 'Revenue',
    balance: 'Budget balance',
    'local-taxes': 'Local taxes and fees',
  },
} as const satisfies Record<
  'ro' | 'en',
  Record<ChallengeEntityMapPreviewKey, string>
>

export const MAP_PREVIEW_MISC_COPY = {
  ro: {
    populationUnit: 'loc.',
    noData: 'Fără date',
    showRevenue: 'Arată venituri',
    showSpending: 'Arată cheltuieli',
    showGroupedRevenue: 'Arată cum sunt grupate veniturile',
    showRevenueSources: 'Arată din ce au venit banii',
    showGroupedSpending: 'Arată cum s-au cheltuit banii',
    showSpendingUses: 'Arată pe ce s-au cheltuit banii',
    showAllSpending: 'Arată toate cheltuielile',
    showAdministrativeSpending: 'Arată cheltuieli administrative primărie',
    showEntityAdministrativeSpending: 'Arată cheltuieli administrative',
    revenueWithoutEconomicCode: 'Veniturile nu au cod economic.',
    showMapPreviewOptions: 'Arată opțiunile hărții',
    hideMapPreviewOptions: 'Ascunde opțiunile hărții',
    showExtraOptions: 'Arată opțiunile suplimentare',
    hideExtraOptions: 'Ascunde opțiunile suplimentare',
    resetFilters: 'Resetează filtrele',
    activeFiltersLabel: 'Filtre active',
    selectedPathLabel: 'Selecție',
    reportLabel: 'Raport',
    normalizationFilterLabel: 'Normalizare',
    expenseTypeLabel: 'Tip cheltuială',
    detailLevel: 'Nivel de detaliu',
    chapter: 'Capitol',
    subchapter: 'Subcapitol',
    paragraph: 'Paragraf',
    allExpenses: 'Toate',
    operationsExpenses: 'Operațiuni',
    developmentExpenses: 'Dezvoltare',
    spendingDistribution: 'Distribuția Cheltuielilor',
    revenueDistribution: 'Distribuția Veniturilor',
    spendingGrouped: 'Cum s-au cheltuit banii',
    spendingUses: 'Pe ce s-au cheltuit banii',
    revenueGrouped: 'Cum sunt grupate veniturile',
    revenueSources: 'Din ce au venit banii',
  },
  en: {
    populationUnit: 'inhabitants',
    noData: 'No data',
    showRevenue: 'Show revenue',
    showSpending: 'Show spending',
    showGroupedRevenue: 'Show how revenue is grouped',
    showRevenueSources: 'Show where the money came from',
    showGroupedSpending: 'Show how the money was spent',
    showSpendingUses: 'Show where the money was spent',
    showAllSpending: 'Show all spending',
    showAdministrativeSpending: 'Show city hall administrative spending',
    showEntityAdministrativeSpending: 'Show administrative spending',
    revenueWithoutEconomicCode: 'Revenue has no economic code.',
    showMapPreviewOptions: 'Show map preview options',
    hideMapPreviewOptions: 'Hide map preview options',
    showExtraOptions: 'Show extra options',
    hideExtraOptions: 'Hide extra options',
    resetFilters: 'Reset filters',
    activeFiltersLabel: 'Active filters',
    selectedPathLabel: 'Selected path',
    reportLabel: 'Report',
    normalizationFilterLabel: 'Normalization',
    expenseTypeLabel: 'Expense type',
    detailLevel: 'Detail level',
    chapter: 'Chapter',
    subchapter: 'Subchapter',
    paragraph: 'Paragraph',
    allExpenses: 'All',
    operationsExpenses: 'Operations',
    developmentExpenses: 'Development',
    spendingDistribution: 'Spending breakdown',
    revenueDistribution: 'Revenue breakdown',
    spendingGrouped: 'How the money was spent',
    spendingUses: 'Where the money was spent',
    revenueGrouped: 'How revenue is grouped',
    revenueSources: 'Where the money came from',
  },
} as const

export function resolveChallengePageLocale(
  locale: ChallengeLocale | undefined,
): 'ro' | 'en' {
  return locale === 'en' ? 'en' : 'ro'
}

export function getLocalizedMapPreviewLabel(
  previewKey: ChallengeEntityMapPreviewKey,
  locale: ChallengeLocale | undefined,
): string {
  return MAP_PREVIEW_LABELS[resolveChallengePageLocale(locale)][previewKey]
}
