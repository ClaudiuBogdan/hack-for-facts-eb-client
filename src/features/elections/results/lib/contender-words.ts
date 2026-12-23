import { plural } from '@lingui/core/macro'
import type { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import type { Contender } from './contenders'

/** A contender's one figure in a county: the share, else the votes, else the mayoralties; a dash where nothing is served. */
export function figureOf(row: Contender, format: ReturnType<typeof useAnalyticsFormat>): string {
  if (row.share !== null) return format.pct(row.share)
  if (row.votes !== null) return plural(row.votes, { one: '# vot', few: '# voturi', other: '# de voturi' })
  return row.seats === null ? '–' : plural(row.seats, { one: '# primărie', few: '# primării', other: '# de primării' })
}
