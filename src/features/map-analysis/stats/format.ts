import { plural, t } from '@lingui/core/macro'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { formatNumber, getUserLocale } from '@/lib/utils'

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

/** English compact numbers as the money formatter writes them (en-US: „1B”, not en-GB's „1bn”). */
const ENGLISH_COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 2 })

/**
 * A bare number for an axis tick or a bin edge: „10 mil.”, „1 mld.”, „500”. In English the convention of the money
 * values (en-US „K”, „M”, „B”), so a tick reads like the values beside it.
 */
export function formatTick(value: number): string {
  return getUserLocale() === 'ro' ? formatNumber(value, 'compact') : ENGLISH_COMPACT.format(value)
}

/** What follows a bare number to make it a value, as `formatValue` writes it: „ RON”, „%”, „ loc.”, nothing. */
function unitSuffix(unit: string | undefined): string {
  const text = unit?.trim() ?? ''
  if (text.length === 0) return ''
  if (text.includes('%')) return '%'
  return ` ${text}`
}

/** A whole count with its thousands separator, in the page's language: „3.186”, „3,186”. */
export function formatCount(value: number): string {
  return formatNumber(value)
}

/**
 * A value written to read back as itself, where a rounded tick would say another value („0,001”, not „0”): every
 * significant digit of the shortest text that names the double, in the page's language; scientific from 10^15, and
 * below 10^-6.
 */
export function formatExact(value: number): string {
  const magnitude = Math.abs(value)
  const digits = magnitude.toExponential().split('e')[0]!.replace('.', '').length
  const scientific = magnitude !== 0 && (magnitude >= 1e15 || magnitude < 1e-6)
  return new Intl.NumberFormat(getUserLocale() === 'ro' ? 'ro-RO' : 'en-US', {
    maximumSignificantDigits: Math.min(21, Math.max(1, digits)),
    ...(scientific ? { notation: 'scientific' as const } : {}),
  }).format(value)
}

/** „10 mil. – 12,59 mil. RON”: the unit once, at the end. */
export function formatRange(from: number, to: number, unit: string | undefined): string {
  return `${formatTick(from)} – ${formatTick(to)}${unitSuffix(unit)}`
}

/**
 * A histogram bin with its edges made plain: the lower edge is in the bin, the upper one is not, except in the last bin,
 * which holds the maximum: „de la 10 mil. până sub 12,59 mil. RON”.
 */
export function formatBinRange(from: number, to: number, last: boolean, unit: string | undefined): string {
  const low = formatTick(from)
  // A bin of one value (on a logarithmic scale, the values above zero all alike), written exactly.
  if (!(to > from)) {
    const exact = `${formatExact(to)}${unitSuffix(unit)}`
    return t`exactly ${exact}`
  }
  const high = `${formatTick(to)}${unitSuffix(unit)}`
  return last ? t`from ${low} to ${high}, inclusive` : t`from ${low} to under ${high}`
}

/** A share of a whole, as a percentage with at most one decimal: „4,2%”; a share above 0 that rounds to 0 is „sub 0,1%”. */
export function formatShare(part: number, whole: number): string {
  if (!(whole > 0)) return '–'
  const rounded = Math.round((part / whole) * 1000) / 10
  if (rounded === 0 && part > 0) {
    const least = `${formatNumber(0.1)}%`
    return t`under ${least}`
  }
  return `${formatNumber(rounded)}%`
}

/** How many times a value is another: „×215”, „×12,4”, „×0,17”, „< ×0,01”; „–” for a factor of 0 or less. */
export function formatFactor(factor: number): string {
  if (!Number.isFinite(factor) || !(factor > 0)) return '–'
  if (factor < 0.01) return `< ×${formatNumber(0.01)}`
  const digits = factor >= 100 ? 0 : factor >= 10 ? 1 : 2
  const rounded = Math.round(factor * 10 ** digits) / 10 ** digits
  return `×${formatNumber(rounded)}`
}

/** A value against the median as a factor; none when either is 0 or less, where „times the median” means nothing. */
export function medianFactorText(value: number, median: number): string | undefined {
  if (!(value > 0) || !(median > 0)) return undefined
  return formatFactor(value / median)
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

/** |ρ| as `formatCorrelation` prints it (two decimals), so the word and the trend agree with the number shown. */
function printedSize(rho: number): number {
  return Math.abs(Math.round(rho * 100) / 100)
}

/** Whether ρ as printed is large enough for a relationship to be seen (≥ 0,2); below it the word is „fără legătură vizibilă”. */
export function hasVisibleRelationship(rho: number): boolean {
  return printedSize(rho) >= 0.2
}

/** A correlation's strength in one word, by its printed size (Evans' bands); the sign is said by the number. */
export function correlationWord(rho: number): string {
  const size = printedSize(rho)
  if (size >= 0.8) return t`very strong relationship`
  if (size >= 0.6) return t`strong relationship`
  if (size >= 0.4) return t`moderate relationship`
  if (hasVisibleRelationship(rho)) return t`weak relationship`
  return t`no visible relationship`
}

/** „4,2” from a factor above 1, for „de 4,2 ori”. */
function timesText(factor: number): string {
  const digits = factor >= 100 ? 0 : factor >= 10 ? 1 : 2
  return formatNumber(Math.round(factor * 10 ** digits) / 10 ** digits)
}

/** A residual that reads as nothing („de 1 ori”, „0 RON”): on the trend, above or below it by rounding only. */
export function isOnTrend(residual: number, yScale: 'linear' | 'log', unit: string | undefined): boolean {
  if (yScale === 'log') return timesText(10 ** Math.abs(residual)) === timesText(1)
  return formatValue(Math.abs(residual), unit) === formatValue(0, unit)
}

/**
 * How far a point is from the trend, in the reader's terms: on a logarithmic axis a residual is a factor („de 4,2 ori
 * peste tendință”), on a linear one a difference in the series' unit („12 mil. RON sub tendință”).
 */
export function residualText(residual: number, yScale: 'linear' | 'log', unit: string | undefined): string {
  if (isOnTrend(residual, yScale, unit)) return t`on the trend`
  if (yScale === 'log') {
    const times = timesText(10 ** Math.abs(residual))
    return residual >= 0 ? t`${times} times above the trend` : t`${times} times below the trend`
  }
  const amount = formatValue(Math.abs(residual), unit)
  return residual >= 0 ? t`${amount} above the trend` : t`${amount} below the trend`
}
