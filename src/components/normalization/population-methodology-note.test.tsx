import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PopulationMethodologyNote } from './population-methodology-note'

describe('PopulationMethodologyNote', () => {
  it('shows the full note by default', () => {
    render(<PopulationMethodologyNote />)
    expect(screen.getByRole('note')).toHaveTextContent(/Population methodology:/)
    expect(screen.queryByRole('button', { name: 'Population methodology' })).not.toBeInTheDocument()
  })

  it('folds the note into one line that expands and collapses in place', () => {
    render(<PopulationMethodologyNote variant="disclosure" />)
    const toggle = screen.getByRole('button', { name: 'Population methodology' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'INS' })).not.toBeInTheDocument()

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('note')).toHaveTextContent(/Population methodology:/)
    expect(screen.getByRole('link', { name: 'INS' })).toHaveAttribute('href', '/ins/seturi/POP107D')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'INS' })).not.toBeInTheDocument()
  })
})
