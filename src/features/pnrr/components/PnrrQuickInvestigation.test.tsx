import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { usePnrrFilterState } from '../hooks/usePnrrFilterState'
import { PnrrQuickInvestigation } from './PnrrQuickInvestigation'

describe('PnrrQuickInvestigation', () => {
  it('offers no view of a check that never runs on the ministry’s list', () => {
    render(<PnrrQuickInvestigation filterState={{} as ReturnType<typeof usePnrrFilterState>} />)

    expect(screen.getAllByRole('button')).toHaveLength(5)
    expect(screen.queryByRole('button', { name: /duplicate/i })).not.toBeInTheDocument()
  })
})
