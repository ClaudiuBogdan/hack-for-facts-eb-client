import { useCallback, useDeferredValue, useEffect, useMemo, useState, type RefObject } from 'react'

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

export type TreemapRangeSelection = Readonly<{
  minValue: number
  maxValue: number
  range: [number, number]
}>

type UseTreemapAmountFilterProps = Readonly<{
  /** The entity page keeps a reader’s selected range across switches between its views. */
  rangeSelection?: RefObject<TreemapRangeSelection | null>
  data: readonly TreemapValueNode[]
  normalization?: Normalization
  currency?: Currency
  /** As `BudgetTreemap`'s: the applied adjustment and the API's CPI base year. */
  inflationAdjusted?: boolean
  realBaseYear?: number | null
}>

export function useTreemapAmountFilter({
  data,
  rangeSelection,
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

  const [selection, setSelection] = useState(() => rangeSelection?.current ?? null)
  const range = useMemo<[number, number]>(
    () => selection?.minValue === minValue && selection.maxValue === maxValue
      ? selection.range
      : [minValue, maxValue],
    [selection, minValue, maxValue],
  )

  useEffect(() => {
    if (selection && (selection.minValue !== minValue || selection.maxValue !== maxValue)) {
      if (rangeSelection) rangeSelection.current = null
      setSelection(null)
    }
  }, [selection, minValue, maxValue, rangeSelection])

  const handleChange = useCallback((nextRange: [number, number]) => {
    const next = { minValue, maxValue, range: nextRange }
    if (rangeSelection) rangeSelection.current = next
    setSelection(next)
  }, [rangeSelection, minValue, maxValue])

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
