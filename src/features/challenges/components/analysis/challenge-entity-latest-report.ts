import { skipToken, useQuery } from '@tanstack/react-query'
import { fetchLatestExecutionMonth } from '@/lib/api/entities-redesign'
import { useReportsConnection } from '@/lib/hooks/useEntityDetails'
import { isCommitmentReportType, type GqlReportType } from '@/schemas/reporting'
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
 * The month the header names. Execution: the newest month with published monthly figures, from the series the chart
 * reads (the report registry can list a month before its figures are published). Commitments: the newest registry
 * report. Read in the browser only, so the server render and the first client render are both pending; a previous
 * scope's report, kept while the new one loads, counts as pending too.
 */
export function useLatestEntityReport({
  entityCui,
  reportType = 'PRINCIPAL_AGGREGATED',
  mainCreditorCui,
}: LatestReportParams): {
  readonly status: LatestReportStatus
  readonly reportDate: string | null
} {
  const isCommitment = isCommitmentReportType(reportType)
  const reports = useReportsConnection({
    filter: { entity_cui: entityCui, report_type: reportType, main_creditor_cui: mainCreditorCui },
    limit: 1,
    offset: 0,
    enabled: isCommitment && entityCui.length > 0,
  })
  const execution = useQuery({
    queryKey: ['entityLatestExecutionMonth', entityCui, reportType, mainCreditorCui ?? null],
    queryFn: isCommitment || !entityCui
      ? skipToken
      : ({ signal }) => fetchLatestExecutionMonth({ cui: entityCui, reportType, mainCreditorCui }, signal),
    staleTime: 5 * 60 * 1000,
  })
  const query = isCommitment ? reports : execution
  if (query.isError) return { status: 'error', reportDate: null }
  if (query.isPending || query.isPlaceholderData) return { status: 'pending', reportDate: null }
  const reportDate = isCommitment ? reports.data?.nodes[0]?.report_date : execution.data && `${execution.data}-01`
  return reportDate ? { status: 'ready', reportDate } : { status: 'none', reportDate: null }
}
