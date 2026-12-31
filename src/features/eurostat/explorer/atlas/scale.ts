import { t } from '@lingui/core/macro'
import { EU, type MetricId, type Observation, type Series } from '@/features/eurostat/model'
import { formatValue } from '../labels'

/** The colour classes of an indicator. With negatives, the classes grade the depth below zero alone. */
export type Classes = {
  readonly breaks: readonly number[]
  readonly signed: boolean
}

/**
 * Fifths of all the states' values in all years: one outlier does not wash out the rest, and a colour keeps its meaning
 * from year to year. Equal thresholds merge, so there can be fewer than five classes.
 */
export function classesOf(series: Series): Classes {
  const values = series.observations.flatMap(({ geo, value }) => (geo === EU || value === null ? [] : [value]))
  const signed = values.some((value) => value < 0)
  const sizes = (signed ? values.filter((value) => value < 0) : values).map(Math.abs).sort((a, b) => a - b)
  const breaks = [0.2, 0.4, 0.6, 0.8].flatMap((part) => {
    const size = sizes[Math.floor(part * sizes.length)]
    // Rounded before use, so the key prints the very threshold that sorts the states.
    return size === undefined ? [] : [Number(size.toFixed(1))]
  })
  return {
    signed,
    breaks: [...new Set(breaks)].filter((size) => size > (sizes[0] ?? 0)),
  }
}

/** The class of a value, from 0, or null for a value that is not below zero on a scale that grades deficits. */
export function classOf({ breaks, signed }: Classes, value: number): number | null {
  if (signed && value >= 0) return null
  return breaks.filter((size) => Math.abs(value) >= size).length
}

/** The figure without its sign for percent, where the unit is printed once for the whole view. */
const bareValue = (value: number, id: MetricId) => formatValue(value, id).replace('%', '')

/** The thresholds as printed under the colour strip, from the lightest class to the darkest. */
export const thresholdsOf = ({ breaks, signed }: Classes, id: MetricId): readonly string[] =>
  breaks.map((size) => bareValue(signed ? -size : size, id))

type ClassRange = { readonly label: string; readonly spoken: string }

/** The exact values a class holds, as `classOf` sorts them, in symbols and in words for screen readers. */
export function rangeOf({ breaks, signed }: Classes, step: number | null, id: MetricId): ClassRange {
  if (step === null) return { label: '≥ 0', spoken: t`0 sau peste` }
  // The end nearer zero is part of the class, the further one is not. Undefined where the class is open.
  const near = step === 0 ? undefined : breaks[step - 1]
  const far = breaks[step]
  const nearText = near === undefined ? '' : bareValue(signed ? -near : near, id)
  const farText = far === undefined ? '' : bareValue(signed ? -far : far, id)

  if (signed) {
    const nearSpoken = near === undefined ? '' : bareValue(near, id)
    const farSpoken = far === undefined ? '' : bareValue(far, id)
    if (near === undefined) {
      return far === undefined
        ? { label: '< 0', spoken: t`sub 0` }
        : {
            label: t`< 0 și > ${farText}`,
            spoken: t`sub 0 și peste minus ${farSpoken}`,
          }
    }
    return far === undefined
      ? { label: `≤ ${nearText}`, spoken: t`cel mult minus ${nearSpoken}` }
      : {
          label: t`≤ ${nearText} și > ${farText}`,
          spoken: t`cel mult minus ${nearSpoken} și peste minus ${farSpoken}`,
        }
  }
  if (near === undefined) {
    return far === undefined
      ? { label: t`toate valorile`, spoken: t`toate valorile` }
      : { label: `< ${farText}`, spoken: t`sub ${farText}` }
  }
  return far === undefined
    ? { label: `≥ ${nearText}`, spoken: t`cel puțin ${nearText}` }
    : {
        label: t`≥ ${nearText} și < ${farText}`,
        spoken: t`cel puțin ${nearText} și sub ${farText}`,
      }
}

/** Every flag in use among points that have a value, with the places that carry it. */
export function flagGroups(
  points: readonly Observation[]
): readonly { readonly flag: string; readonly geos: readonly string[] }[] {
  const flagged = points.filter(({ value, flag }) => value !== null && flag !== '')
  return [...new Set(flagged.map(({ flag }) => flag))].map((flag) => ({
    flag,
    geos: flagged.filter((point) => point.flag === flag).map(({ geo }) => geo),
  }))
}
