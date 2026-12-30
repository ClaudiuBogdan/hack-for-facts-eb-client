import { t } from '@lingui/core/macro'
import type { HubFact } from '@/features/statistics/components/hub/hub-figures'

/** Money on the scale of its magnitude, as the front door's figures: „36,4 mil. lei", „5,9 mld. lei", „799.410 lei", „0,01 lei". */
export function moneyFact(value: number): Pick<HubFact, 'value' | 'digits' | 'unit'> {
  if (Math.abs(value) >= 1e9) return { value: Math.round(value / 1e8) / 10, digits: 1, unit: t`mld. lei` }
  if (Math.abs(value) >= 1e6) return { value: Math.round(value / 1e5) / 10, digits: 1, unit: t`mil. lei` }
  if (value > 0 && value < 1) return { value, digits: 2, unit: 'lei' }
  return { value: Math.round(value), digits: 0, unit: 'lei' }
}

/** A share as a figure, by the words' own rule (`shareText`): a part never reads 100. */
export function shareFact(share: number): Pick<HubFact, 'value' | 'digits' | 'unit'> {
  if (share >= 1 || share < 0.995) return { value: Math.round(Math.min(share, 1) * 100), digits: 0, unit: '%' }
  return { value: Math.min(Math.floor(share * 1000) / 10, 99.9), digits: 1, unit: '%' }
}
