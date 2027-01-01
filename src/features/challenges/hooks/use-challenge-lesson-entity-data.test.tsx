import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { toReportTypeValue } from '@/schemas/reporting'
import {
  buildLessonTrend,
  CHALLENGE_LESSON_DEFAULT_CURRENCY,
  CHALLENGE_LESSON_REPORT_PERIOD,
  useChallengeLessonNationalAggregatedLineItems,
  useChallengeLessonSubordinateRanking,
} from './use-challenge-lesson-entity-data'

const fetchAggregatedLineItemsMock = vi.fn()
const fetchEntityAnalyticsMock = vi.fn()

vi.mock('@/lib/api/entity-analytics', () => ({
  fetchCompleteAggregatedLineItems: (...args: unknown[]) => fetchAggregatedLineItemsMock(...args),
}))

vi.mock('@/lib/api/entity-ranking-redesign', () => ({
  fetchRedesignEntitySubordinateRanking: (...args: unknown[]) =>
    fetchEntityAnalyticsMock(...args),
}))

describe('buildLessonTrend', () => {
  const series = (points: readonly (readonly [string | number, number])[], missingPeriods?: string[]) => ({
    seriesId: 's',
    xAxis: { name: 'Period', type: 'STRING' as const, unit: 'YEAR' },
    yAxis: { name: 'Amount', type: 'FLOAT' as const, unit: 'RON' },
    data: points.map(([x, y]) => ({ x, y })),
    ...(missingPeriods ? { missingPeriods } : {}),
  }) as Parameters<typeof buildLessonTrend>[0]

  it('compares the lesson’s year, 2025, with 2024, though the series goes on into a year under way', () => {
    expect(buildLessonTrend(series([['2024', 100], ['2025', 120], ['2026', 60]]))).toEqual({ previousValue: 100, currentValue: 120 })
    expect(buildLessonTrend(series([[2024, 100], [2025, 120]]))).toEqual({ previousValue: 100, currentValue: 120 })
  })

  it('compares nothing when one of the two years is missing', () => {
    expect(buildLessonTrend(series([['2023', 100], ['2025', 120]]))).toBeUndefined()
    expect(buildLessonTrend(series([['2024', 0], ['2025', 120]], ['2024']))).toBeUndefined()
    expect(buildLessonTrend(null)).toBeUndefined()
  })
})

describe('useChallengeLessonNationalAggregatedLineItems', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchAggregatedLineItemsMock.mockResolvedValue({
      nodes: [],
      pageInfo: {
        totalCount: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    })
    fetchEntityAnalyticsMock.mockResolvedValue({
      nodes: [],
      pageInfo: {
        totalCount: 0,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    })
  })

  it('requests an all-UAT aggregated filter with lesson defaults', async () => {
    const queryClient = createTestQueryClient()
    const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    renderHook(
      () =>
        useChallengeLessonNationalAggregatedLineItems({
          accountCategory: 'ch',
          excludeEconomicPrefixes: ['51.01', '51.02'],
        }),
      { wrapper },
    )

    await waitFor(() => {
      expect(fetchAggregatedLineItemsMock).toHaveBeenCalledTimes(1)
    })

    expect(fetchAggregatedLineItemsMock).toHaveBeenCalledWith({
        account_category: 'ch',
        report_period: CHALLENGE_LESSON_REPORT_PERIOD,
        report_type: toReportTypeValue('PRINCIPAL_AGGREGATED'),
        normalization: 'total',
        currency: CHALLENGE_LESSON_DEFAULT_CURRENCY,
        inflation_adjusted: false,
        is_uat: true,
        exclude: {
          economic_prefixes: ['51.01', '51.02'],
        },
    }, expect.any(AbortSignal))
  })

  it('requests 2025 subordinate rankings with lesson defaults', async () => {
    const queryClient = createTestQueryClient()
    const wrapper = ({ children }: { readonly children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    renderHook(
      () =>
        useChallengeLessonSubordinateRanking({
          entityCui: '12345678',
        }),
      { wrapper },
    )

    await waitFor(() => {
      expect(fetchEntityAnalyticsMock).toHaveBeenCalledTimes(1)
    })

    expect(fetchEntityAnalyticsMock).toHaveBeenCalledWith({
      entityCui: '12345678',
      reportPeriod: CHALLENGE_LESSON_REPORT_PERIOD,
      normalizationOptions: {
        currency: CHALLENGE_LESSON_DEFAULT_CURRENCY,
        inflation_adjusted: false,
      },
    })
  })
})
