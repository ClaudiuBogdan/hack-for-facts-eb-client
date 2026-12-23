import { describe, expect, it } from 'vitest'
import { result, votes } from '../../test/catalog-fixtures'
import { contendersOf } from './contenders'
import { seatGroups, seatsInHalfCircle } from './chamber'

const seats = (label: string, value: string, kind: 'party' | 'minority_org' = 'party') => votes({ kind, label }, value, null, { measure: 'mandates', allocationPhase: 'final' })

describe('a chamber', () => {
  it('names the lists with a colour, then groups the small ones and the national minorities', () => {
    const rows = contendersOf(result({ tallies: [
      seats('PARTIDUL SOCIAL DEMOCRAT', '86'),
      ...['A', 'B', 'C', 'D', 'E'].map((name, index) => seats(`LISTA ${name}`, String(9 - index))),
      seats('ORGANIZAȚIA EXEMPLU UNU', '1', 'minority_org'),
      seats('ORGANIZAȚIA EXEMPLU DOI', '1', 'minority_org'),
    ] }), 'chamber')
    const groups = seatGroups(rows)
    expect(groups.map(({ name, seats: held }) => [name, held])).toEqual([['PSD', 86], ['Lista A', 9], ['Lista B', 8], ['Lista C', 7], ['Alte partide', 11], ['Minoritățile naționale', 2]])
    expect(groups.reduce((sum, row) => sum + (row.seats ?? 0), 0)).toBe(rows.reduce((sum, row) => sum + (row.seats ?? 0), 0))
  })

  it('keeps the name of a list that would be alone in its group, and leaves out one without seats', () => {
    const rows = contendersOf(result({ tallies: [seats('PARTIDUL SOCIAL DEMOCRAT', '86'), seats('ORGANIZAȚIA EXEMPLU UNU', '1', 'minority_org'), seats('LISTA A', '0')] }), 'chamber')
    expect(seatGroups(rows).map((row) => row.name)).toEqual(['PSD', 'Organizația Exemplu Unu'])
  })

  it.each([331, 134, 33, 10, 2, 1])('has a place for each of its %i seats, inside the drawing and none on another', (total) => {
    const places = seatsInHalfCircle(total)
    expect(places).toHaveLength(total)
    expect(new Set(places.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`)).size).toBe(total)
    expect(places.every(({ x, y }) => x >= 6 && x <= 202 && y >= 6 && y <= 104.01)).toBe(true)
  })
})
