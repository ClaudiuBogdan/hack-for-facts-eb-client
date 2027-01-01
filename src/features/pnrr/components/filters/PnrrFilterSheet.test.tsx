import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { usePnrrFilterState } from '../../hooks/usePnrrFilterState'
import { FIXTURE_EXCHANGE_RATES } from '../../lib/pnrr-api-snapshot.fixture'
import { PnrrCurrencyProvider } from '../../lib/PnrrCurrencyProvider'
import { PnrrFilterSheet } from './PnrrFilterSheet'

const filterState = new Proxy({ search: {} }, { get: (state, key) => (key in state ? Reflect.get(state, key) : vi.fn()) }) as unknown as ReturnType<typeof usePnrrFilterState>

describe('the currency in the filters', () => {
  it.each([
    ['is offered with the rates', FIXTURE_EXCHANGE_RATES, 3],
    ['is not offered without them: every amount stays as published', null, 0],
  ])('%s', (_what, rates, choices) => {
    render(
      <PnrrCurrencyProvider currency="RON" rates={rates}>
        <PnrrFilterSheet open onOpenChange={vi.fn()} facets={null} filterState={filterState} showTrigger={false} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.queryAllByRole('radio', { name: /^Display (estimated )?values in/ })).toHaveLength(choices)
    expect(screen.queryAllByText('Currency')).toHaveLength(choices > 0 ? 1 : 0)
  })
})
