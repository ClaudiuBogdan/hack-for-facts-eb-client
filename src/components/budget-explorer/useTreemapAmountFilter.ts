import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'

import { getNormalizationUnit } from '@/lib/utils'
import type { Currency, Normalization } from '@/schemas/charts'
import { getTreemapValueBounds } from './treemap-visible-nodes'

type TreemapValueNode = Readonly<{
  value: number
}>

export type TreemapAmountFilter = Readonly<{
  minValue: number
  maxValue: number
  range: [number, number]
  onChange: (value: [number, number]) => void
}>

type UseTreemapAmountFilterProps = Readonly<{
  data: readonly TreemapValueNode[]
  normalization?: Normalization
  currency?: Currency
  /** As `BudgetTreemap`'s: the applied adjustment and the API's CPI base year. */
  inflationAdjusted?: boolean
  realBaseYear?: number | null
}>

export function useTreemapAmountFilter({
  data,
  normalization,
  currency,
  inflationAdjusted,
  realBaseYear,
}: UseTreemapAmountFilterProps) {
  const deferredData = useDeferredValue(data)

  const { minValue, maxValue } = useMemo(
    () => getTreemapValueBounds(deferredData),
    [deferredData],
  )

  const [range, setRange] = useState<[number, number]>([minValue, maxValue])

  useEffect(() => {
    setRange([minValue, maxValue])
  }, [minValue, maxValue])

  const handleChange = useCallback((nextRange: [number, number]) => {
    setRange(nextRange)
  }, [])

  const amountFilter = useMemo<TreemapAmountFilter>(
    () => ({
      minValue,
      maxValue,
      range,
      onChange: handleChange,
    }),
    [handleChange, maxValue, minValue, range],
  )

  const unit = useMemo(
    () => getNormalizationUnit({ normalization: normalization ?? 'total', currency, inflation_adjusted: inflationAdjusted, real_base_year: realBaseYear }),
    [currency, inflationAdjusted, normalization, realBaseYear],
  )

  return {
    amountFilter,
    unit,
  }
}
