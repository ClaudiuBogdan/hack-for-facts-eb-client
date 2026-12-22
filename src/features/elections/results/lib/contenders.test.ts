import { describe, expect, it } from 'vitest'
import { contest, independent, result, votes } from '../../test/catalog-fixtures'
import { contendersOf, firstOf, hundredOf, isDuel, loneAwardsOf, seatPhasesOf, strengths } from './contenders'

const seats = (label: string, value: string, allocationPhase: 'final' | 'man_1' | 'man_2') => votes(label, value, null, { measure: 'mandates', allocationPhase })

describe('a contest’s contenders', () => {
  it('orders them by votes, with the short party name and the printed one kept', () => {
    const rows = contendersOf(result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '584', '32.02'), votes('PARTIDUL NAȚIONAL LIBERAL', '1124', '61.62')] }), 'local_council')
    expect(rows.map(({ name, full, votes: count, share }) => [name, full, count, share?.toFixed(4)])).toEqual([
      ['PNL', 'Partidul Național Liberal', 1124, '0.6162'],
      ['PSD', 'Partidul Social Democrat', 584, '0.3202'],
    ])
  })

  it('names a candidate with the backing party, and an independent by the ballot name', () => {
    const rows = contendersOf(result({ tallies: [
      votes('PARTIDUL SOCIAL DEMOCRAT', '20', '50.00', { candidate: { label: 'ANA EXEMPLU' } }),
      votes(independent('ION EXEMPLU'), '10', '25.00'),
      votes('LISTA LOCALĂ EXEMPLU', '9', '22.50', { candidate: { label: 'DAN EXEMPLU' } }),
    ] }), 'mayor')
    expect(rows.map(({ name, party, line }) => [name, party, line])).toEqual([
      ['Ana Exemplu', 'PSD', 'psd'],
      ['Ion Exemplu', undefined, 'ind'],
      ['Dan Exemplu', 'Lista Locală Exemplu', 'other'],
    ])
  })

  it('keeps a missing share missing and marks a known defect', () => {
    const [row] = contendersOf(result({ tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '1124', null, { status: 'SUSPECT' })] }), 'mayor')
    expect(row).toMatchObject({ share: null, votes: 1124, suspect: true })
  })

  it('marks who received a single seat, and gives a list its seats', () => {
    const named = votes('PARTIDUL SOCIAL DEMOCRAT', '20', '50.00', { candidate: { label: 'ANA EXEMPLU' } })
    const mayor = contendersOf(result({ tallies: [named, votes('PARTIDUL NAȚIONAL LIBERAL', '30', '50.00'), seats('PARTIDUL SOCIAL DEMOCRAT', '1', 'final')] }), 'mayor')
    expect(mayor.map(({ name, awarded, seats: count }) => [name, awarded, count])).toEqual([['PNL', false, null], ['Ana Exemplu', true, null]])
    const council = contendersOf(result({ tallies: [votes('PARTIDUL NAȚIONAL LIBERAL', '30', '50.00'), seats('PARTIDUL NAȚIONAL LIBERAL', '9', 'final')] }), 'local_council')
    expect(council[0]).toMatchObject({ awarded: false, seats: 9 })
  })

  it('keeps an alliance’s printed name where the analytics draw it on a party’s line', () => {
    const rows = contendersOf(result({ tallies: [votes('ALIANȚA USR PLUS', '9', '45.00', { candidate: { label: 'ANA EXEMPLU' } }), votes('ALIANȚA AUR', '8', '40.00'), votes('UNIUNEA SALVAȚI ROMÂNIA', '3', '15.00')] }), 'mayor')
    expect(rows.map(({ name, party, line }) => [name, party, line])).toEqual([['Ana Exemplu', 'Alianța USR PLUS', 'usr'], ['Alianța AUR', undefined, 'aur'], ['USR', undefined, 'usr']])
  })

  it('says a seat on its own where two contenders share the label it is given to', () => {
    const twice = (name: string, value: string) => votes('PARTIDUL SOCIAL DEMOCRAT', value, '50.00', { candidate: { label: name } })
    const shared = result({ tallies: [twice('ANA EXEMPLU', '20'), twice('ION EXEMPLU', '19'), seats('PARTIDUL SOCIAL DEMOCRAT', '1', 'final')] })
    expect(contendersOf(shared, 'mayor').some((row) => row.awarded)).toBe(false)
    expect(loneAwardsOf(shared, 'mayor')).toEqual(['PSD'])
    expect(loneAwardsOf(result({ tallies: [twice('ANA EXEMPLU', '20'), seats('PARTIDUL SOCIAL DEMOCRAT', '1', 'final')] }), 'mayor')).toEqual([])
  })

  it('orders a result with mandates alone by them, without votes', () => {
    const rows = contendersOf(result({ tallies: [seats('LISTA A', '1', 'final'), seats('LISTA B', '3', 'final')] }), 'chamber')
    expect(rows.map(({ name, votes: count, seats: held }) => [name, count, held])).toEqual([['Lista B', null, 3], ['Lista A', null, 1]])
  })

  it('tells contenders of one colour apart by strength', () => {
    const rows = contendersOf(result({ tallies: [votes(independent('ANA EXEMPLU'), '9', '40.00'), votes(independent('ION EXEMPLU'), '8', '35.00'), votes(independent('DAN EXEMPLU'), '7', '25.00')] }), 'mayor')
    expect(new Set(strengths(rows).values()).size).toBe(3)
  })
})

describe('seats by allocation', () => {
  it('uses the final allocation where one is served', () => {
    const phases = seatPhasesOf(result({ tallies: [seats('LISTA A', '3', 'man_1'), seats('LISTA A', '4', 'final')] }))
    expect(phases.map(({ key, rows }) => [key, rows.map((row) => row.seats)])).toEqual([['final', [4]]])
  })

  it('keeps two allocations apart where there is no final one, never summed', () => {
    const phases = seatPhasesOf(result({ tallies: [seats('LISTA A', '3', 'man_1'), seats('LISTA B', '5', 'man_1'), seats('LISTA A', '1', 'man_2'), seats('LISTA B', '0', 'man_2')] }))
    expect(phases.map(({ key, rows }) => [key, rows.map((row) => [row.name, row.seats])])).toEqual([
      ['man_1', [['Lista B', 5], ['Lista A', 3]]],
      ['man_2', [['Lista A', 1]]],
    ])
  })
})

describe('a hundred votes', () => {
  it.each([
    [['33.34', '33.33', '33.33'], 5],
    [['42.50', '29.42', '9.35', '5.89', '4.57', '3.56', '2.82', '1.89'], 4],
    [['100.00'], 5],
    [['49.995', '0.004'], 5],
  ])('always adds up to 100 (%j)', (percents, named) => {
    const rows = contendersOf(result({ tallies: percents.map((percent, index) => votes(`LISTA ${index}`, String(1000 - index), percent)) }), 'local_council')
    const parts = hundredOf(rows, named)
    expect(parts.reduce((sum, part) => sum + part.squares, 0)).toBe(100)
    expect(parts.every((part) => part.squares >= 0)).toBe(true)
  })

  it('draws the votes nobody listed holds as a part of their own, never as someone’s', () => {
    const parts = hundredOf(contendersOf(result({ tallies: [votes('LISTA A', '60', '60.00')] }), 'mayor'), 6)
    expect(parts.map(({ row, unlisted, squares }) => [row?.name ?? null, unlisted, squares])).toEqual([['Lista A', false, 60], [null, true, 40]])
  })

  it('sets two against each other only where they hold the votes between them', () => {
    const pair = (a: string, b: string) => contendersOf(result({ tallies: [votes('LISTA A', '4', a), votes('LISTA B', '3', b)] }), 'mayor')
    expect(isDuel(pair('57.14', '42.86'))).toBe(true)
    expect(isDuel(pair('40.00', '30.00'))).toBe(false)
  })

  it('draws nothing where a share is missing', () => {
    expect(hundredOf(contendersOf(result({ tallies: [votes('LISTA A', '5', null)] }), 'local_council'), 5)).toEqual([])
  })
})

describe('who came first', () => {
  it('takes the first two and their gap from the result’s own race', () => {
    expect(firstOf(contest(), result())).toMatchObject({ kind: 'first', first: { name: 'PNL' }, second: { name: 'PSD' }, gapVotes: 540, gapPoints: 0.2961 })
  })

  it('names no first where the server computed no race, the contest was annulled or the list of candidates is incomplete', () => {
    expect(firstOf(contest(), result({ race: null }))).toBeNull()
    expect(firstOf(contest({ status: 'annulled' }), result())).toBeNull()
    expect(firstOf(contest(), result({ tallies: [votes('LISTA A', '5', '60.00', { issues: ['INCOMPLETE_BALLOT_ROSTER'] })] }))).toBeNull()
    expect(firstOf(contest(), null)).toBeNull()
  })

  it('names no first from counts of a part of the place, nor from the independents counted together', () => {
    expect(firstOf(contest(), result({ tallies: [votes('LISTA A', '5', '60.00', { geographicCompleteness: 'partial' }), votes('LISTA B', '4', '40.00', { geographicCompleteness: 'partial' })] }))).toBeNull()
    expect(firstOf(contest(), result({ tallies: [votes({ kind: 'independents_bucket', label: 'INDEPENDENȚI' }, '9', '60.00'), votes('LISTA B', '4', '40.00')] }))).toBeNull()
  })

  it('says a tie, and a single candidate without a gap', () => {
    expect(firstOf(contest(), result({ race: { tied: true, marginVotes: '0', marginPoints: '0.00', issues: [] } }))).toEqual({ kind: 'tie' })
    expect(firstOf(contest(), result({ tallies: [votes('LISTA A', '5', '100.00')], race: { tied: false, marginVotes: null, marginPoints: null, issues: [] } }))).toMatchObject({ kind: 'first', second: null, gapVotes: null, gapPoints: null })
  })

  it('never ranks a referendum’s answers', () => {
    expect(firstOf(contest({ office: 'referendum:q1' }), result())).toBeNull()
  })
})
