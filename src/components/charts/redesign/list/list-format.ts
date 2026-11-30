import { t } from '@lingui/core/macro'
import { plural } from '@lingui/core/macro'
import type { ChartType } from '@/schemas/constants'

/** A chart's type in the reader's words, as the chart page's type menu names it. */
export function chartTypeLabel(type: ChartType | string): string {
  switch (type) {
    case 'line':
      return t`Linie`
    case 'bar':
      return t`Bare`
    case 'area':
      return t`Arie`
    case 'bar-aggr':
      return t`Bare, total`
    case 'pie-aggr':
      return t`Disc, total`
    case 'treemap-aggr':
      return t`Treemap, total`
    case 'sankey-aggr':
      return t`Sankey, total`
    default:
      return type
  }
}

export function seriesCountLabel(count: number): string {
  return plural(count, { one: '# serie', few: '# serii', other: '# de serii' })
}

const UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
]

/** „acum 5 ore”, „ieri”, in the page's language; a moment ago for anything under a minute. */
export function relativeTime(iso: string, locale: string, now: number = Date.now()): string {
  const seconds = (Date.parse(iso) - now) / 1000
  if (!Number.isFinite(seconds)) return ''
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit)
  }
  return format.format(0, 'minute')
}
