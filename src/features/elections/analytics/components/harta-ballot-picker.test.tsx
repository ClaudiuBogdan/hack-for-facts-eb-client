import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { HartaBallotPicker } from './harta-ballot-picker'

describe('HartaBallotPicker, the election by kind then year', () => {
  it('opens a kind on its newest election', () => {
    const onBallot = vi.fn()
    render(<HartaBallotPicker ballot="c2024" onBallot={onBallot} />)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Alegerea' })).getByRole('radio', { name: 'Consilii județene' }))
    expect(onBallot).toHaveBeenCalledWith('cj2024')
  })

  it('shows the chosen kind’s years, the chosen one checked, the annulled round marked', () => {
    render(<HartaBallotPicker ballot="p2024a" onBallot={vi.fn()} />)
    const years = screen.getByRole('radiogroup', { name: 'Anul' })
    expect(within(years).getAllByRole('radio').map((chip) => chip.textContent)).toEqual(['2025 · t2', '2025 · t1', '2024 · t1 · tur anulat', '2019 · t2', '2019 · t1', '2014 · t2', '2014 · t1', '2000 · t2', '2000 · t1'])
    expect(within(years).getByRole('radio', { name: '2024 · t1 · tur anulat' })).toHaveAttribute('aria-checked', 'true')
    expect(within(screen.getByRole('radiogroup', { name: 'Alegerea' })).getByRole('radio', { name: 'Președinte' })).toHaveAttribute('aria-checked', 'true')
  })

  it('picks a year, and ignores a click on the chip already chosen', () => {
    const onBallot = vi.fn()
    render(<HartaBallotPicker ballot="cj2016" onBallot={onBallot} />)
    const years = screen.getByRole('radiogroup', { name: 'Anul' })
    fireEvent.click(within(years).getByRole('radio', { name: '2004' }))
    expect(onBallot).toHaveBeenCalledWith('cj2004')
    onBallot.mockClear()
    fireEvent.click(within(years).getByRole('radio', { name: '2016' }))
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Alegerea' })).getByRole('radio', { name: 'Consilii județene' }))
    expect(onBallot).not.toHaveBeenCalled()
  })
})

it('offers both Senate county ballots, newest first', () => {
  const onBallot = vi.fn()
  render(<HartaBallotPicker ballot="s2024" onBallot={onBallot} />)
  const years = within(screen.getByRole('radiogroup', { name: 'Anul' }))
  expect(years.getAllByRole('radio').map(chip => chip.textContent)).toEqual(['2024', '2020'])
  fireEvent.click(years.getByRole('radio', { name: '2020' }))
  expect(onBallot).toHaveBeenCalledWith('s2020')
})

it.each(['m2024', 'lc2024'] as const)('offers only %s with a local party breakdown', ballot => {
  render(<HartaBallotPicker ballot={ballot} onBallot={vi.fn()} />)
  const years = within(screen.getByRole('radiogroup', { name: 'Anul' }))
  expect(years.getAllByRole('radio').map(chip => chip.textContent)).toEqual(['2024'])
})
