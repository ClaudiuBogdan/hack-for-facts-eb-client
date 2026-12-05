/**
 * The map's names in the page's language: its title, its series (legend, tooltip) and its colour classes.
 * Copied from challenge-entity-analysis-page.tsx (`MAP_PREVIEW_BASE_NAMES`, `MAP_PREVIEW_SERIES_LABELS`,
 * `formatLocalizedMapPreviewName`, `localizeMapPreviewState`), private there, so the group map reads as the entity page's.
 */
import { MAP_PREVIEW_MISC_COPY } from '@/features/challenges/components/analysis/challenge-entity-analysis-copy'
import type { ChallengeEntityMapPreviewKey } from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'

type Locale = 'ro' | 'en'

const MAP_BASE_NAMES = {
  ro: {
    expenses: 'Cheltuieli UAT',
    income: 'Venituri UAT',
    balance: 'Balanță bugetară UAT',
    'local-taxes': 'Taxe și impozite locale UAT',
  },
  en: {
    expenses: 'Expenses by UAT',
    income: 'Revenue by UAT',
    balance: 'Budget Balance by UAT',
    'local-taxes': 'Local Taxes and Fees by UAT',
  },
} as const satisfies Record<Locale, Record<ChallengeEntityMapPreviewKey, string>>

const MAP_SERIES_LABELS = {
  ro: {
    expenses: 'Cheltuieli',
    income: 'Venituri',
    'balance-income': 'Venituri',
    'balance-expenses': 'Cheltuieli',
    balance: 'Balanță bugetară',
    'local-taxes-property': 'Impozite și taxe pe proprietate',
    'local-taxes-goods-use': 'Taxe pe utilizarea bunurilor',
    'local-taxes': 'Taxe și impozite locale',
    'population-2021': 'Populație',
  },
  en: {
    expenses: 'Expenses',
    income: 'Revenue',
    'balance-income': 'Revenue',
    'balance-expenses': 'Expenses',
    balance: 'Budget balance',
    'local-taxes-property': 'Property taxes and fees',
    'local-taxes-goods-use': 'Taxes on goods use',
    'local-taxes': 'Local taxes and fees',
    'population-2021': 'Population',
  },
} as const satisfies Record<Locale, Record<string, string>>

/** „Cheltuieli UAT (2025)", „Expenses by UAT (2025)": the card's title. */
export const localizedMapName = (key: ChallengeEntityMapPreviewKey, locale: Locale, periodLabel: string): string => `${MAP_BASE_NAMES[locale][key]} (${periodLabel})`

/** The map's state with its name, series labels (population with its unit) and colour classes in the page's language. */
export function localizeMapState(key: ChallengeEntityMapPreviewKey, state: AdvancedMapAnalyticsUrlState, locale: Locale): AdvancedMapAnalyticsUrlState {
  const labels: Readonly<Record<string, string>> = MAP_SERIES_LABELS[locale]
  const misc = MAP_PREVIEW_MISC_COPY[locale]
  const title = MAP_BASE_NAMES[locale][key]
  return {
    ...state,
    mapName: title,
    series: state.series.map((series) => {
      if (series.type === 'geojson-dataset-series') return { ...series, label: labels['population-2021'] ?? series.label, unit: misc.populationUnit }
      const label = labels[series.id]
      return label === undefined ? series : { ...series, label }
    }),
    binsPresets: state.binsPresets.map((preset) => ({
      ...preset,
      label: title,
      config: { ...preset.config, title, noData: { ...preset.config.noData, label: misc.noData } },
    })),
  }
}
