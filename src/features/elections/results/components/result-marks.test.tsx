import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { independent, result, votes } from '../../test/catalog-fixtures'
import { contendersOf, seatPhasesOf } from '../lib/contenders'
import { Duel, HundredVotes, Ranking, SeatPhases } from './result-marks'

const lists = (count: number) => contendersOf(result({ tallies: Array.from({ length: count }, (_, index) => votes(`LISTA ${index + 1}`, String(1000 - index), '5.00')) }), 'local_council')

describe('a ranking', () => {
  it('names each contender with their party, their share and their votes', () => {
    const rows = contendersOf(result({ tallies: [
      votes('PARTIDUL SOCIAL DEMOCRAT', '1124', '61.62', { candidate: { label: 'ANA EXEMPLU' } }),
      votes(independent('ION EXEMPLU'), '584', '32.02'),
    ] }), 'mayor')
    render(<Ranking rows={rows} />)
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent(/^Ana Exemplu · PSD61.62%1[.,]124 de voturi$/u)
    expect(items[1]).toHaveTextContent('Ion Exemplu · independent32.02%584 de voturi')
  })

  it('says a known defect and who received the seat on their own row, and a missing share as a dash', () => {
    const named = votes('PARTIDUL SOCIAL DEMOCRAT', '20', null, { status: 'SUSPECT', candidate: { label: 'ANA EXEMPLU' } })
    render(<Ranking rows={contendersOf(result({ tallies: [named, votes('PARTIDUL SOCIAL DEMOCRAT', '1', null, { measure: 'mandates', allocationPhase: 'final' }), votes('LISTA B', '30', '60.00')] }), 'mayor')} />)
    const row = screen.getByText('Ana Exemplu').closest('li')
    expect(row).toHaveTextContent('defect cunoscut')
    expect(row).toHaveTextContent('a primit mandatul')
    expect(within(row!).getByLabelText('Fără procent')).toBeInTheDocument()
    expect(screen.getByText('Lista B').closest('li')).not.toHaveTextContent('a primit mandatul')
  })

  it('opens from the first few to all, and back', () => {
    render(<Ranking rows={lists(9)} top={4} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    const more = screen.getByRole('button', { name: 'Arată toate rândurile (9)' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(screen.getAllByRole('listitem')).toHaveLength(9)
    fireEvent.click(screen.getByRole('button', { name: 'Arată mai puțin' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
  })

  it('ranks seats where there are no votes', () => {
    render(<Ranking rows={contendersOf(result({ tallies: [votes('LISTA A', '12', null, { measure: 'mandates', allocationPhase: 'final' })] }), 'chamber')} />)
    expect(screen.getByRole('listitem')).toHaveTextContent(/^Lista A12 (?:de )?mandate$/u)
  })
})

describe('the pictures', () => {
  it('describes the hundred votes in words, the rest together', () => {
    render(<HundredVotes rows={contendersOf(result({ tallies: [votes('LISTA A', '60', '60.00'), votes('LISTA B', '30', '30.00'), votes('LISTA C', '10', '10.00')] }), 'local_council')} named={2} />)
    expect(screen.getByRole('img')).toHaveAccessibleName('Din 100 de voturi valabile: Lista A 60, Lista B 30, ceilalți 10')
  })

  it('sets two answers against each other', () => {
    render(<Duel rows={contendersOf(result({ tallies: [votes({ kind: 'ballot_option', label: 'DA' }, '10', '62.50'), votes({ kind: 'ballot_option', label: 'NU' }, '6', '37.50')] }), 'referendum:q1')} />)
    expect(screen.getByText('62.50%')).toBeInTheDocument()
    expect(screen.getByText('37.50%')).toBeInTheDocument()
    expect(screen.getByText(/^6 (?:de )?voturi$/u)).toBeInTheDocument()
  })

  it('draws nothing of a duel whose shares are missing', () => {
    const { container } = render(<Duel rows={contendersOf(result({ tallies: [votes('LISTA A', '10', null), votes('LISTA B', '6', null)] }), 'mayor')} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('titles each allocation of seats with its own total', () => {
    const seat = (label: string, value: string, phase: 'man_1' | 'man_2') => votes(label, value, null, { measure: 'mandates', allocationPhase: phase })
    render(<SeatPhases phases={seatPhasesOf(result({ tallies: [seat('LISTA A', '30', 'man_1'), seat('LISTA B', '3', 'man_1'), seat('LISTA A', '2', 'man_2')] }))} />)
    expect(screen.getByRole('heading', { name: 'Mandate, prima repartizare: 33' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mandate, a doua repartizare: 2' })).toBeInTheDocument()
    expect(screen.queryByText('35')).not.toBeInTheDocument()
  })
})
