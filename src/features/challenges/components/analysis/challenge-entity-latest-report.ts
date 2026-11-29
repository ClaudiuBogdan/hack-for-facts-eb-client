import { useReportsConnection } from '@/lib/hooks/useEntityDetails'
import type { GqlReportType } from '@/schemas/reporting'
import type { ChallengeLocale } from '../../types'

export type LatestReportParams = {
  readonly entityCui: string
  readonly reportType?: GqlReportType
  readonly mainCreditorCui?: string
}

export type LatestReportStatus = 'pending' | 'ready' | 'none' | 'error'

// A whole ISO date, optionally with a time; nothing trails it.
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/
const TIMESTAMP = /^\d+$/

function toUtcDate(reportDate: string): Date | null {
  const iso = ISO_DATE.exec(reportDate)
  if (iso) {
    const [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    const date = new Date(Date.UTC(year, month - 1, day))
    // A day the month does not have (2025-02-31) would roll into the next month: refuse it.
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
  }
  if (TIMESTAMP.test(reportDate)) return new Date(Number(reportDate))
  return null
}

/**
 * The month a report covers, as a reader says it: „octombrie 2026”, "October 2026". A report's date is the last day of
 * its period (the API's `reportDate`, or a timestamp from the older API), read in UTC so no timezone moves it a month.
 */
export function reportMonthLabel(reportDate: string | null | undefined, locale: ChallengeLocale): string | null {
  if (!reportDate) return null
  const date = toUtcDate(reportDate)
  if (!date || Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'ro-RO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

/**
 * The entity's newest report for the report type (and main creditor) the page shows. The API lists reports newest
 * first, so one is enough. Read in the browser only: on the server the query waits, so the server and the first
 * client render agree. A report of the previous type, kept while the new one loads, counts as still waiting.
 */
export function useLatestEntityReport({ entityCui, reportType, mainCreditorCui }: LatestReportParams): {
  readonly status: LatestReportStatus
  readonly reportDate: string | null
} {
  const query = useReportsConnection({
    filter: { entity_cui: entityCui, report_type: reportType, main_creditor_cui: mainCreditorCui },
    limit: 1,
    offset: 0,
    enabled: entityCui.length > 0,
  })
  if (query.isError) return { status: 'error', reportDate: null }
  if (query.isPending || query.isPlaceholderData) return { status: 'pending', reportDate: null }
  const reportDate = query.data?.nodes[0]?.report_date ?? null
  return { status: reportDate ? 'ready' : 'none', reportDate }
}
