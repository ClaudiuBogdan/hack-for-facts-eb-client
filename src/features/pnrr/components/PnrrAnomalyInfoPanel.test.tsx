import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { computeAggregates } from '../lib/data-transform'
import { PnrrAnomalyInfoPanel } from './PnrrAnomalyInfoPanel'

describe('PnrrAnomalyInfoPanel', () => {
  it('guides through the checks that run on the list, and through no other', () => {
    render(<PnrrAnomalyInfoPanel open onOpenChange={() => {}} aggregates={computeAggregates([])} />)

    expect(screen.getByText('Large value without published financial progress')).toBeInTheDocument()
    expect(screen.queryByText('Possible duplicates with different data')).not.toBeInTheDocument()
  })
})
