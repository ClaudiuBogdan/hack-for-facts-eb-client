import { t } from '@lingui/core/macro'
import type { Series } from '@/schemas/charts'

/** What a series is, in a reader's words. */
export function seriesKindLabel(type: Series['type']): string {
  switch (type) {
    case 'line-items-aggregated-yearly':
      return t`Execuție bugetară`
    case 'commitments-analytics':
      return t`Angajamente`
    case 'aggregated-series-calculation':
      return t`Calcul`
    case 'custom-series':
      return t`Date proprii`
    case 'custom-series-value':
      return t`Valoare constantă`
    case 'static-series':
      return t`Set de date`
    case 'ins-series':
      return t`Statistică INS`
    case 'companies-analytics':
      return t`Firme`
    default:
      return type
  }
}
