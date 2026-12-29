import { EU, type MetricId, type Observation, type Series } from '@/features/eurostat/model'
import { flagLabel, formatValue } from '../labels'

/** The colour classes of an indicator. With negatives, the classes grade the depth below zero alone. */
export type Classes = { readonly breaks: readonly number[]; readonly signed: boolean }

/**
 * Fifths of all the states' values in all years: one outlier does not wash out the rest, and a colour keeps its meaning
 * from year to year. Equal thresholds merge, so there can be fewer than five classes.
 */
export function classesOf(series: Series): Classes {
  const values = series.observations.flatMap(({ geo, value }) =>
    geo === EU || value === null ? [] : [value]
  )
  const signed = values.some((value) => value < 0)
  const sizes = (signed ? values.filter((value) => value < 0) : values).map(Math.abs).sort((a, b) => a - b)
  const breaks = [0.2, 0.4, 0.6, 0.8].flatMap((part) => {
    const size = sizes[Math.floor(part * sizes.length)]
    // Rounded before use, so the key prints the very threshold that sorts the states.
    return size === undefined ? [] : [Number(size.toFixed(1))]
  })
  return { signed, breaks: [...new Set(breaks)].filter((size) => size > (sizes[0] ?? 0)) }
}

/** The class of a value, from 0, or null for a value that is not below zero on a scale that grades deficits. */
export function classOf({ breaks, signed }: Classes, value: number): number | null {
  if (signed && value >= 0) return null
  return breaks.filter((size) => Math.abs(value) >= size).length
}

/** The figure without its sign for percent, where the unit is printed once for the whole view. */
export const bareValue = (value: number | null, id: MetricId) => formatValue(value, id).replace('%', '')

/** Every flag in use among points that have a value, spelled out once. */
export function flagNote(points: readonly Observation[]): string {
  const flags = new Set(points.flatMap(({ value, flag }) => (value === null || flag === '' ? [] : [flag])))
  return [...flags].map((flag) => `${flag} = ${flagLabel(flag)}`).join(' · ')
}
