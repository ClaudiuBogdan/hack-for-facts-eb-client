import { plural, t } from '@lingui/core/macro'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { formatNumber } from '@/lib/utils'

/**
 * The report's numbers and counted nouns. Every number goes through the app's own formatters, the ones the map's table
 * and tooltips use („mii”, „mil.”, „mld.”), so a tick, a tooltip and a table cell never disagree (audit 3.5).
 */

/** What a series has a value for: the nouns the report counts in. */
export type EntityKind = 'uat' | 'county' | 'group'

/** A value with its unit, as the table writes it: „14,17 mil. RON”, „3,01 mii loc.”. */
export function formatValue(value: number, unit: string | undefined): string {
  return formatAdvancedMapAnalyticsSeriesValue(value, unit)
}

/** A bare number for an axis tick or a bin edge: „10 mil.”, „1 mld.”, „500”. */
export function formatTick(value: number): string {
  return formatNumber(value, 'compact')
}

/** A whole count with its thousands separator, in the page's language: „3.186”, „3,186”. */
export function formatCount(value: number): string {
  return formatNumber(value)
}

/** „10 mil. – 12,59 mil. RON”: the unit once, at the end. */
export function formatRange(from: number, to: number, unit: string | undefined): string {
  return `${formatTick(from)} – ${formatValue(to, unit)}`
}

/** A share of a whole, as a percentage with at most one decimal: „4,2%”. */
export function formatShare(part: number, whole: number): string {
  if (!(whole > 0)) return '–'
  return `${formatNumber(Math.round((part / whole) * 1000) / 10)}%`
}

/** How many times a value is another: „×215”, „×12,4”, „×0,17”. */
export function formatFactor(factor: number): string {
  if (!Number.isFinite(factor)) return '–'
  const digits = factor >= 100 ? 0 : factor >= 10 ? 1 : 2
  const rounded = Math.round(factor * 10 ** digits) / 10 ** digits
  return `×${formatNumber(rounded)}`
}

/** A correlation, two decimals, with a real minus sign: „0,93”, „−0,41”. */
export function formatCorrelation(value: number): string {
  const text = formatNumber(Math.abs(Math.round(value * 100) / 100))
  return value < -0.005 ? `−${text}` : text
}

/**
 * „1 UAT”, „12 UAT-uri”, „3.186 de UAT-uri”. The number is written by `formatCount`, as the counts beside it are, in the
 * page's language („3,186 UATs” in English).
 */
export function countText(kind: EntityKind, count: number): string {
  const shown = formatCount(count)
  if (kind === 'group') return plural(count, { one: `${shown} group`, other: `${shown} groups` })
  if (kind === 'county') return plural(count, { one: `${shown} county`, other: `${shown} counties` })
  return plural(count, { one: `${shown} UAT`, other: `${shown} UATs` })
}

/** „180 de UAT-uri neobișnuite”, „1 grup neobișnuit”; the number written as `countText` writes it. */
export function unusualCountText(kind: EntityKind, count: number): string {
  const shown = formatCount(count)
  if (kind === 'group') return plural(count, { one: `${shown} unusual group`, other: `${shown} unusual groups` })
  if (kind === 'county') return plural(count, { one: `${shown} unusual county`, other: `${shown} unusual counties` })
  return plural(count, { one: `${shown} unusual UAT`, other: `${shown} unusual UATs` })
}

/** The plural noun alone, for a column head or an axis title: „UAT-uri”. */
export function entityNoun(kind: EntityKind): string {
  if (kind === 'group') return t`Groups`
  if (kind === 'county') return t`Counties`
  return t`UATs`
}

/** The plural noun inside a sentence: „UAT-uri”, „județe”, „grupuri”. */
export function entityNounInSentence(kind: EntityKind): string {
  if (kind === 'group') return t`groups`
  if (kind === 'county') return t`counties`
  return t`UATs`
}

/** The singular noun, for a column head: „UAT”. */
export function entityNounOne(kind: EntityKind): string {
  if (kind === 'group') return t`Group`
  if (kind === 'county') return t`County`
  return t`UAT`
}

/** A correlation's strength in one word, by its size; the sign is said by the number. */
export function correlationWord(rho: number): string {
  const size = Math.abs(rho)
  if (size >= 0.8) return t`very strong relationship`
  if (size >= 0.6) return t`strong relationship`
  if (size >= 0.4) return t`moderate relationship`
  if (size >= 0.2) return t`weak relationship`
  return t`no visible relationship`
}

/** „4,2” from a factor above 1, for „de 4,2 ori”. */
function timesText(factor: number): string {
  const digits = factor >= 100 ? 0 : factor >= 10 ? 1 : 2
  return formatNumber(Math.round(factor * 10 ** digits) / 10 ** digits)
}

/**
 * How far a point is from the trend, in the reader's terms: on a logarithmic axis a residual is a factor („de 4,2 ori
 * peste tendință”), on a linear one a difference in the series' unit („12 mil. RON sub tendință”).
 */
export function residualText(residual: number, yScale: 'linear' | 'log', unit: string | undefined): string {
  if (yScale === 'log') {
    const times = timesText(10 ** Math.abs(residual))
    return residual >= 0 ? t`${times} times above the trend` : t`${times} times below the trend`
  }
  const amount = formatValue(Math.abs(residual), unit)
  return residual >= 0 ? t`${amount} above the trend` : t`${amount} below the trend`
}
