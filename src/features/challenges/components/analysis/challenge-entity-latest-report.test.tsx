import { render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { reportMonthLabel } from './challenge-entity-latest-report'
import { ChallengeEntityLatestReportLine } from './challenge-entity-latest-report-line'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))

function registry(reportDate: string | null) {
  return {
    budgetReports: {
      items: [{
        reportId: 'r-1',
        entityCui: '4267117',
        entityName: 'Municipiul București',
        reportType: 'Executie - Angajamente bugetare agregat principal',
        reportDate,
        reportingYear: 2026,
        mainCreditorCui: '4267117',
        budgetSectorId: 2,
        downloadLinks: [],
      }],
      total: 1,
      estimated: false,
      caveats: [],
    },
  }
}

function renderLine(element: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(element, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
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
    vi.mocked(graphqlQuery).mockReset().mockImplementation(async (document) =>
      document.includes('GetEntityReports')
        ? registry('2026-11-30')
        : { budgetTimeseries: [{ periodLabel: '2026-10' }] },
    )
  })

  it('shows published October figures while the registry already lists November', async () => {
    const { rerender } = renderLine(
      <ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" locale="ro" />,
    )
    await waitFor(() => expect(line()).toHaveTextContent('Ultimul raport: octombrie 2026'))
    expect(line()).toHaveAttribute('data-state', 'ready')

    rerender(<ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" locale="en" />)
    expect(line()).toHaveTextContent('October 2026')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(vi.mocked(graphqlQuery).mock.calls[0][0]).toContain('GetEntityLatestExecutionMonth')
  })

  it('reads only the newest registry report for commitments', async () => {
    renderLine(
      <ChallengeEntityLatestReportLine entityCui="4267117" reportType="COMMITMENT_PRINCIPAL_AGGREGATED" mainCreditorCui="123" locale="ro" />,
    )
    await waitFor(() => expect(line()).toHaveTextContent('Ultimul raport: noiembrie 2026'))
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
    expect(graphqlQuery).toHaveBeenCalledWith(
      expect.stringContaining('GetEntityReports'),
      {
        filter: {
          entityCui: { eq: '4267117' },
          reportType: { eq: 'Executie - Angajamente bugetare agregat principal' },
          mainCreditorCui: { eq: '123' },
        },
        page: 1,
        pageSize: 1,
      },
      expect.any(Object),
    )
  })

  it.each([
    { reportType: 'DETAILED', mainCreditorCui: '123', sent: 'EXECUTION_DETAILED' },
    { reportType: 'PRINCIPAL_AGGREGATED', mainCreditorCui: '456', sent: 'EXECUTION_AGG_PRINCIPAL' },
  ] as const)('hides the old month while switching to $reportType / $mainCreditorCui', async (scope) => {
    const { rerender } = renderLine(
      <ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" mainCreditorCui="123" locale="ro" />,
    )
    await waitFor(() => expect(line()).toHaveTextContent('octombrie 2026'))

    vi.mocked(graphqlQuery).mockResolvedValueOnce({ budgetTimeseries: [{ periodLabel: '2026-09' }] })
    rerender(
      <ChallengeEntityLatestReportLine entityCui="4267117" reportType={scope.reportType} mainCreditorCui={scope.mainCreditorCui} locale="ro" />,
    )
    expect(line()).toHaveAttribute('data-state', 'pending')
    expect(line()).not.toHaveTextContent('octombrie')
    expect(line().querySelector('[data-slot="skeleton"]')).not.toBeNull()
    await waitFor(() => expect(line()).toHaveTextContent('septembrie 2026'))
    expect(vi.mocked(graphqlQuery).mock.calls[1][1]).toStrictEqual({
      cui: '4267117',
      reportType: scope.sent,
      mainCreditorCui: scope.mainCreditorCui,
    })
  })

  it('hides the old commitments month while switching creditor', async () => {
    const { rerender } = renderLine(
      <ChallengeEntityLatestReportLine entityCui="4267117" reportType="COMMITMENT_PRINCIPAL_AGGREGATED" mainCreditorCui="123" locale="ro" />,
    )
    await waitFor(() => expect(line()).toHaveTextContent('noiembrie 2026'))

    vi.mocked(graphqlQuery).mockResolvedValueOnce(registry('2026-08-31'))
    rerender(
      <ChallengeEntityLatestReportLine entityCui="4267117" reportType="COMMITMENT_PRINCIPAL_AGGREGATED" mainCreditorCui="456" locale="ro" />,
    )
    expect(line()).toHaveAttribute('data-state', 'pending')
    expect(line()).not.toHaveTextContent('noiembrie')
    await waitFor(() => expect(line()).toHaveTextContent('august 2026'))
    expect(vi.mocked(graphqlQuery).mock.calls[1][0]).toContain('GetEntityReports')
  })

  it('stays empty, keeping its room, when no month is published', async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce({ budgetTimeseries: [] })
    renderLine(<ChallengeEntityLatestReportLine entityCui="4267117" locale="ro" />)

    await waitFor(() => expect(line()).toHaveAttribute('data-state', 'none'))
    expect(line()).toBeEmptyDOMElement()
    expect(line()).toHaveClass('min-h-5')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('stays empty, keeping its room, when the read fails', async () => {
    vi.mocked(graphqlQuery).mockRejectedValueOnce(new Error('Read failed'))
    renderLine(<ChallengeEntityLatestReportLine entityCui="4267117" locale="ro" />)

    await waitFor(() => expect(line()).toHaveAttribute('data-state', 'error'))
    expect(line()).toBeEmptyDOMElement()
    expect(line()).toHaveClass('min-h-5')
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it.each(['', null])('stays empty when the newest commitment report has date %s', async (date) => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(registry(date))
    renderLine(<ChallengeEntityLatestReportLine entityCui="4267117" reportType="COMMITMENT_PRINCIPAL_AGGREGATED" locale="ro" />)
    await waitFor(() => expect(line()).toHaveAttribute('data-state', 'none'))
    expect(line()).toBeEmptyDOMElement()
  })

  describe('on the server (QA review focus 5)', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('renders the waiting line and makes no request', () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch')

      const html = renderToString(
        <QueryClientProvider client={new QueryClient()}>
          <ChallengeEntityLatestReportLine entityCui="4267117" reportType="PRINCIPAL_AGGREGATED" locale="ro" />
        </QueryClientProvider>,
      )

      expect(html).toContain('data-state="pending"')
      expect(html).not.toContain('Ultimul raport')
      expect(graphqlQuery).not.toHaveBeenCalled()
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  })
})
