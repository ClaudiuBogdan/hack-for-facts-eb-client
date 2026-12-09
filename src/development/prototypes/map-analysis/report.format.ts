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

/** A whole count with its thousands separator: „3.186”. */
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

/** „1 UAT”, „12 UAT-uri”, „3.186 de UAT-uri”. */
export function countText(kind: EntityKind, count: number): string {
  if (kind === 'group') return plural(count, { one: '# grup', few: '# grupuri', other: '# de grupuri' })
  if (kind === 'county') return plural(count, { one: '# județ', few: '# județe', other: '# de județe' })
  return plural(count, { one: '# UAT', few: '# UAT-uri', other: '# de UAT-uri' })
}

/** „180 de UAT-uri neobișnuite”, „1 grup neobișnuit”. */
export function unusualCountText(kind: EntityKind, count: number): string {
  if (kind === 'group') return plural(count, { one: '# grup neobișnuit', few: '# grupuri neobișnuite', other: '# de grupuri neobișnuite' })
  if (kind === 'county') return plural(count, { one: '# județ neobișnuit', few: '# județe neobișnuite', other: '# de județe neobișnuite' })
  return plural(count, { one: '# UAT neobișnuit', few: '# UAT-uri neobișnuite', other: '# de UAT-uri neobișnuite' })
}

/** The plural noun alone, for a column head or an axis title: „UAT-uri”. */
export function entityNoun(kind: EntityKind): string {
  if (kind === 'group') return t`Grupuri`
  if (kind === 'county') return t`Județe`
  return t`UAT-uri`
}

/** The singular noun, for a column head: „UAT”. */
export function entityNounOne(kind: EntityKind): string {
  if (kind === 'group') return t`Grup`
  if (kind === 'county') return t`Județ`
  return t`UAT`
}

/** A correlation's strength in one word, by its size; the sign is said by the number. */
export function correlationWord(rho: number): string {
  const size = Math.abs(rho)
  if (size >= 0.8) return t`legătură foarte puternică`
  if (size >= 0.6) return t`legătură puternică`
  if (size >= 0.4) return t`legătură moderată`
  if (size >= 0.2) return t`legătură slabă`
  return t`fără legătură vizibilă`
}

/** „de 4,2 ori” from a factor above 1. */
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
    const factor = 10 ** Math.abs(residual)
    return residual >= 0 ? t`de ${timesText(factor)} ori peste tendință` : t`de ${timesText(factor)} ori sub tendință`
  }
  const amount = formatValue(Math.abs(residual), unit)
  return residual >= 0 ? t`${amount} peste tendință` : t`${amount} sub tendință`
}
