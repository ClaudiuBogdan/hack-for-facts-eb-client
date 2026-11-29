import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReportConnection, ReportNode } from '@/lib/api/entities'
import { reportMonthLabel } from './challenge-entity-latest-report'
import { ChallengeEntityLatestReportLine } from './challenge-entity-latest-report-line'

const reportsConnectionMock = vi.fn()
let useRealHook = false

// The real hook for the server-render test, the mock everywhere else.
vi.mock('@/lib/hooks/useEntityDetails', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hooks/useEntityDetails')>()
  return {
    ...actual,
    useReportsConnection: (...args: Parameters<typeof actual.useReportsConnection>) =>
      useRealHook ? actual.useReportsConnection(...args) : reportsConnectionMock(...args),
  }
})

function report(reportDate: string): ReportNode {
  return {
    report_id: 'r-1',
    reporting_year: 2026,
    report_type: 'Executie bugetara agregata la nivel de ordonator principal',
    report_date: reportDate,
    download_links: [],
    main_creditor: { cui: '4267117', name: '4267117' },
    budgetSector: { sector_id: '2', sector_description: '2' },
  }
}

function connection(nodes: ReportNode[]): ReportConnection {
  return { nodes, pageInfo: { totalCount: nodes.length, hasNextPage: false, hasPreviousPage: false } }
}

function answer(state: { data?: ReportConnection; isPending?: boolean; isPlaceholderData?: boolean; isError?: boolean }) {
  reportsConnectionMock.mockReturnValue({
    data: state.data,
    isPending: state.isPending ?? false,
    isPlaceholderData: state.isPlaceholderData ?? false,
    isError: state.isError ?? false,
  })
}

function line() {
  return screen.getByTestId('entity-latest-report')
}

describe('reportMonthLabel', () => {
  it('names the month of an ISO report date, read as UTC', () => {
    expect(reportMonthLabel('2026-10-31', 'ro')).toBe('octombrie 2026')
    expect(reportMonthLabel('2026-10-31', 'en')).toBe('October 2026')
  })

  it('reads a numeric timestamp, as the older API sent', () => {
    expect(reportMonthLabel(String(Date.UTC(2025, 11, 31)), 'ro')).toBe('decembrie 2025')
  })

  it('reads an ISO date with a time, by its calendar date', () => {
    expect(reportMonthLabel('2026-10-31T00:00:00Z', 'ro')).toBe('octombrie 2026')
  })

  it('refuses a date with trailing text or a day the month does not have (Codex review)', () => {
    expect(reportMonthLabel('2025-10-31junk', 'ro')).toBeNull()
    expect(reportMonthLabel('2025-02-31', 'ro')).toBeNull()
    expect(reportMonthLabel('2025-13-01', 'ro')).toBeNull()
  })

  it('gives nothing for a missing or unreadable date', () => {
    expect(reportMonthLabel(null, 'ro')).toBeNull()
    expect(reportMonthLabel(undefined, 'ro')).toBeNull()
    expect(reportMonthLabel('', 'ro')).toBeNull()
    expect(reportMonthLabel('not-a-date', 'ro')).toBeNull()
  })
})

describe('ChallengeEntityLatestReportLine', () => {
  beforeEach(() => {
    useRealHook = false
    reportsConnectionMock.mockReset()
  })

  it('asks for the one newest report of the entity, its report type and main creditor, with no date range', () => {
    answer({ isPending: true })
    render(<ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" locale="ro" />)

    expect(reportsConnectionMock).toHaveBeenCalledWith({
      filter: { entity_cui: '4267117', report_type: 'PRINCIPAL_AGGREGATED', main_creditor_cui: undefined },
      limit: 1,
      offset: 0,
      enabled: true,
    })
  })

  it('says the month of the newest report', () => {
    answer({ data: connection([report('2026-10-31')]) })
    render(<ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" locale="ro" />)

    expect(line()).toHaveAttribute('data-state', 'ready')
    expect(line()).toHaveTextContent('Ultimul raport: octombrie 2026')
  })

  it('waits, never showing the previous report type\'s month, while a new one loads (QA review focus 3)', () => {
    answer({ data: connection([report('2026-10-31')]), isPlaceholderData: true })
    render(<ChallengeEntityLatestReportLine entityCui="4267117" reportType="DETAILED" locale="ro" />)

    expect(line()).toHaveAttribute('data-state', 'pending')
    expect(line()).not.toHaveTextContent('octombrie')
    expect(line().querySelector('[data-slot="skeleton"]')).not.toBeNull()
  })

  it('stays empty, keeping its room, when the entity has no report', () => {
    answer({ data: connection([]) })
    render(<ChallengeEntityLatestReportLine entityCui="4267117" locale="ro" />)

    expect(line()).toHaveAttribute('data-state', 'none')
    expect(line()).toHaveTextContent('')
    expect(line()).toHaveClass('min-h-5')
  })

  it('stays empty, keeping its room, when the read fails', () => {
    answer({ isError: true })
    render(<ChallengeEntityLatestReportLine entityCui="4267117" locale="ro" />)

    expect(line()).toHaveAttribute('data-state', 'error')
    expect(line()).toHaveTextContent('')
    expect(line()).toHaveClass('min-h-5')
  })

  it('stays empty when the newest report has no date (QA review focus 2)', () => {
    answer({ data: connection([report('')]) })
    const { unmount } = render(<ChallengeEntityLatestReportLine entityCui="4267117" locale="ro" />)
    expect(line()).toHaveAttribute('data-state', 'none')
    expect(line()).toHaveTextContent('')
    unmount()

    answer({ data: connection([report(null as unknown as string)]) })
    render(<ChallengeEntityLatestReportLine entityCui="4267117" locale="ro" />)
    expect(line()).toHaveAttribute('data-state', 'none')
  })

  describe('on the server (QA review focus 5)', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('renders the waiting line and makes no request', () => {
      useRealHook = true
      const fetchSpy = vi.spyOn(globalThis, 'fetch')

      const html = renderToString(
        <QueryClientProvider client={new QueryClient()}>
          <ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" locale="ro" />
        </QueryClientProvider>,
      )

      expect(html).toContain('data-state="pending"')
      expect(html).not.toContain('Ultimul raport')
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  })
})
