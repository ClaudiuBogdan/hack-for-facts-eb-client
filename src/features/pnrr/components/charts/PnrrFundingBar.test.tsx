import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FIXTURE_EXCHANGE_RATES } from '../../lib/pnrr-api-snapshot.fixture'
import { PnrrCurrencyProvider } from '../../lib/PnrrCurrencyProvider'
import { PnrrFundingBar } from './PnrrFundingBar'
import type { PnrrAggregates } from '@/schemas/pnrr'

function makeAggregates(
  overrides: Partial<PnrrAggregates> = {},
): PnrrAggregates {
  return {
    rawTotalValue: 300,
    deduplicatedTotalValue: 300,
    projectCount: 2,
    projectRecordCount: 2,
    rawProjectCount: 2,
    deduplicatedProjectCount: 2,
    completedCount: 0,
    completedValue: 0,
    inProgressCount: 2,
    notStartedCount: 0,
    missingFinProgressCount: 0,
    missingFinProgressPercent: 0,
    loanTotal: 200,
    loanPercent: 66.67,
    grantTotal: 100,
    mixedTotal: 0,
    componentStats: {},
    countyStats: {},
    anomalyCounts: {
      'financial-overrun': { count: 0, value: 0 },
      'stalled-completion': { count: 0, value: 0 },
      'payment-ahead-delivery': { count: 0, value: 0 },
      'large-low-progress': { count: 0, value: 0 },
    },
    dataQualitySignalCounts: {
      'duplicate-conflict': { count: 0, value: 0 },
      'large-missing-financial-progress': { count: 0, value: 0 },
      'completed-missing-financial-progress': { count: 0, value: 0 },
    },
    topBeneficiaries: [],
    ...overrides,
  }
}

describe('PnrrFundingBar', () => {
  it('hides the mixed funding category when it has no value', () => {
    render(
      <PnrrCurrencyProvider currency="EUR" rates={FIXTURE_EXCHANGE_RATES}>
        <PnrrFundingBar aggregates={makeAggregates()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getByText('Grant / Loan')).toBeInTheDocument()
    expect(screen.queryByText('Grant / Loan / Mixt')).not.toBeInTheDocument()
    expect(screen.getAllByText('Grant')).toHaveLength(2)
    expect(screen.getAllByText('Loan')).toHaveLength(2)
    expect(screen.queryByText('Grant + loan')).not.toBeInTheDocument()
  })

  it('shows the mixed funding category when present', () => {
    render(
      <PnrrCurrencyProvider currency="EUR" rates={FIXTURE_EXCHANGE_RATES}>
        <PnrrFundingBar
          aggregates={makeAggregates({ rawTotalValue: 350, mixedTotal: 50 })}
        />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getByText('Grant / Loan / Mixt')).toBeInTheDocument()
    expect(screen.getAllByText('Grant + loan')).toHaveLength(2)
  })

  it.each([
    ['EUR', FIXTURE_EXCHANGE_RATES, '20 M EUR'],
    ['RON', FIXTURE_EXCHANGE_RATES, '100 M RON'],
    ['EUR', null, '100 M RON'],
  ] as const)('shows its amounts in the currency of the page (%s)', (currency, rates, amount) => {
    render(
      <PnrrCurrencyProvider currency={currency} rates={rates}>
        <PnrrFundingBar aggregates={makeAggregates({ grantTotal: 100_000_000, loanTotal: 0 })} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getAllByText('Grant')[1].parentElement).toHaveTextContent(`Grant${amount}100%`)
  })
})
