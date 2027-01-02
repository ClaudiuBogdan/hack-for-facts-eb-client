import { describe, expect, it } from 'vitest'
import { parseAgendaPointsSearch, parseCommitteeBillsSearch, parseInitiativesSearch } from './record-page-search'

describe('what a record page keeps in its address', () => {
  it('an agenda: the points chosen, never the default', () => {
    expect(parseAgendaPointsSearch({ puncte: 'urgenta' })).toEqual({ puncte: 'urgenta' })
    for (const puncte of ['toate', 'altceva', 3, undefined, '']) expect(parseAgendaPointsSearch({ puncte })).toEqual({ puncte: undefined })
  })

  it('a member’s initiatives: a later page', () => {
    expect(parseInitiativesSearch({ page: 3 })).toEqual({ page: 3 })
    expect(parseInitiativesSearch({ page: '3' })).toEqual({ page: 3 })
    for (const page of [1, 0, -2, 2.5, 'x', '', undefined, 1e9]) expect(parseInitiativesSearch({ page })).toEqual({ page: undefined })
  })

  it('a committee: the words, a number typed among them, and the stage', () => {
    expect(parseCommitteeBillsSearch({ q: ' buget ', stadiu: 'respins' })).toEqual({ q: 'buget', stadiu: 'respins' })
    // The router reads `?q=2024` as a number.
    expect(parseCommitteeBillsSearch({ q: 2024 })).toEqual({ q: '2024', stadiu: undefined })
    for (const search of [{}, { q: '  ', stadiu: 'rejected' }, { q: {}, stadiu: 4 }]) expect(parseCommitteeBillsSearch(search)).toEqual({ q: undefined, stadiu: undefined })
  })
})
