import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { processPnrrApiObservations } from '../../lib/data-transform'
import { makeObservation } from '../../lib/pnrr-api-snapshot.fixture'
import { PnrrCurrencyProvider } from '../../lib/PnrrCurrencyProvider'
import { PnrrProjectDrawer } from './PnrrProjectDrawer'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('../PnrrEntityShortcutLinks', () => ({ PnrrEntityShortcutLinks: () => null }))

const MARK = 'Not in the total: it repeats the same contract.'

describe('PnrrProjectDrawer', () => {
  it('marks the record left out of the total, under its published amount, and no other', () => {
    const { projects } = processPnrrApiObservations([
      { ...makeObservation({ sourceObservationId: 'obs-repeat', euContributionRon: '250000.00' }), repeatsObservationId: 'obs-1' },
      makeObservation(),
    ])
    render(
      <PnrrCurrencyProvider currency="RON" rates={null}>
        <PnrrProjectDrawer project={projects[0]} onClose={vi.fn()} />
      </PnrrCurrencyProvider>,
    )

    expect(screen.getAllByText(MARK)).toHaveLength(1)
    expect(screen.getByText(MARK).previousElementSibling).toHaveTextContent(/250,000/)
  })
})
