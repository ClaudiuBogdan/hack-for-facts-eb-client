import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PopulationMethodologyNote } from './population-methodology-note'

describe('PopulationMethodologyNote', () => {
  it('shows the full note, with its INS link', () => {
    render(<PopulationMethodologyNote />)
    expect(screen.getByRole('note')).toHaveTextContent(/Population methodology:/)
    expect(screen.getByRole('link', { name: 'INS' })).toHaveAttribute('href', '/ins/seturi/POP107D')
  })
})
