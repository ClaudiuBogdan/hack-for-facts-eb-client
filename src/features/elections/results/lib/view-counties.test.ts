import { describe, expect, it } from 'vitest'
import { independent, result, votes } from '../../test/catalog-fixtures'
import type { LineCount } from '../../analytics/lib/lines'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import type { MapCounties, PresidentMap } from '../../analytics/lib/party-map'
import { contendersOf } from './contenders'
import { mayorRowsOf } from './election-views'
import { bestCountyOf, mayoraltyCounties, partyCounties, presidentCounties, referendumCounties } from './view-counties'

const count = (line: LineCount['line'], value: number): LineCount => ({ line, value, suspect: false })
const counties = (...items: readonly (readonly [string, readonly LineCount[]])[]) =>
  ({ ballot: 'c2020', counties: items.map(([code, rows]) => ({ code, votes: rows, whole: rows.reduce((sum, row) => sum + row.value, 0), verified: true })) }) as MapCounties

describe('a result by county', () => {
  const country = contendersOf(result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '60', '60.00'), votes('ALIANȚA USR PLUS', '40', '40.00')] }), 'chamber')

  it('keeps an alliance’s printed name in every county, where the county’s read has only its line', () => {
    const results = partyCounties(counties(['CJ', [count('usr', 30), count('psd', 10), count('other', 5)]], ['TR', [count('psd', 90), count('usr', 5)]]), country)
    expect(results.get('CJ')?.leader).toMatchObject({ name: 'Alianța USR PLUS', votes: 30 })
    expect(results.get('CJ')?.rows.map((row) => row.name)).toEqual(['Alianța USR PLUS', 'PSD', 'Alte partide'])
    expect(results.get('TR')?.leader).toMatchObject({ name: 'PSD' })
    expect(bestCountyOf(results, 'Alianța USR PLUS')).toMatchObject({ code: 'CJ' })
    expect(bestCountyOf(results, 'Alt nume')).toBeNull()
  })

  it('names a line two lists share by the party, never by one of them', () => {
    const both = contendersOf(result({ tallies: [votes('ALIANȚA USR PLUS', '40', '40.00'), votes('UNIUNEA SALVAȚI ROMÂNIA', '20', '20.00')] }), 'local_council')
    expect(partyCounties(counties(['CJ', [count('usr', 30)]]), both).get('CJ')?.rows[0]?.name).toBe('USR')
  })

  it('has no first at a tie, or where the small lists together outnumber the largest', () => {
    const results = partyCounties(counties(['CJ', [count('usr', 30), count('psd', 30)]], ['TR', [count('psd', 10), count('other', 40)]]), country)
    expect(results.get('CJ')?.leader).toBe('tie')
    expect(results.get('TR')?.leader).toBeNull()
  })

  it('meets a president’s candidate by the national votes, never by a guess', () => {
    const people = contendersOf(result({ tallies: [votes(independent('ANA EXEMPLU'), '700', '53.60'), votes('PARTIDUL SOCIAL DEMOCRAT', '600', '46.40', { candidate: { label: 'ION EXEMPLU' } })] }), 'president')
    const map = { ballot: 'p2025b', candidates: [{ label: 'PSD', line: 'psd', votes: 600 }, { label: 'Ana Exemplu', line: 'ind', votes: 700 }], counties: [{ code: 'CJ', votes: [10, 20], shares: [0.33, 0.67], whole: 30, verified: true, suspects: [false, false] }, { code: 'TR', votes: [10, null], whole: 10, verified: true, suspects: [false, false] }] } as unknown as PresidentMap
    const results = presidentCounties(map, people)
    expect(results.get('CJ')?.rows.map((row) => row.name)).toEqual(['Ana Exemplu', 'Ion Exemplu'])
    expect(results.get('CJ')?.leader).toMatchObject({ name: 'Ana Exemplu', votes: 20 })
    // A candidate the county has no row for is missing there, not zero.
    expect(results.get('TR')?.rows).toHaveLength(1)
    const twins = contendersOf(result({ tallies: [votes(independent('ANA EXEMPLU'), '600', '50.00'), votes(independent('ION EXEMPLU'), '600', '50.00')] }), 'president')
    expect(presidentCounties(map, twins).get('CJ')?.rows.map((row) => row.name)).toEqual(['Ana Exemplu', 'PSD'])
  })

  it('gives a referendum’s two answers their shares, and leaves out one not served', () => {
    const answers = contendersOf(result({ tallies: [votes({ kind: 'ballot_option', label: 'DA' }, '80', '80.00'), votes({ kind: 'ballot_option', label: 'NU' }, '20', '20.00')] }), 'referendum:q1')
    const county = (code: string, yes: number | null, no: number | null) => ({ code, yes, no, rate: null, voted: null, registered: null }) as never
    const results = referendumCounties([county('CJ', 0.4, 0.6), county('TR', null, null)], answers)
    expect(results.get('CJ')?.leader).toMatchObject({ name: 'Nu', share: 0.6 })
    expect(results.get('TR')).toEqual({ rows: [], leader: null })
  })

  it('counts each county’s mayoralties under the country’s names', () => {
    const lists = mayorRowsOf({ lines: [{ key: 'psd', line: 'psd', name: 'PSD', value: 3 }, { key: 'pnl', line: 'pnl', name: 'PNL', value: 2 }], rest: 1, counted: 6, missing: 0 })
    const place = (county: string, key: string) => ({ county, winner: { key, label: key, families: [key] } })
    const places = [place('CJ', 'pnl'), place('CJ', 'pnl'), place('CJ', 'psd'), place('CJ', 'lista-a'), place('TR', 'psd'), place('TR', 'psd'), { county: 'TR', winner: null }]
    const edition = { places: new Map(places.map((item, index) => [String(index), item])), unmatched: new Set(['5']) } as unknown as MayoraltyEdition
    const results = mayoraltyCounties(edition, lists)
    expect(results.get('CJ')?.rows.map(({ name, seats }) => [name, seats])).toEqual([['PNL', 2], ['PSD', 1], ['Alte liste', 1]])
    expect(results.get('CJ')?.leader).toMatchObject({ name: 'PNL' })
    // A place without a match today is counted nowhere, as in the country's total.
    expect(results.get('TR')?.rows.map(({ seats }) => seats)).toEqual([1])
  })
})
