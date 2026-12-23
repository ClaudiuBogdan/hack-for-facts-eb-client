import { describe, expect, it } from 'vitest'
import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { localityLeaders } from './locality-leaders'

const quality = (column: string, extra: object = {}) => ({ column, status: 'VERIFIED', completeness: 'complete', finality: 'final', coverageState: 'usable', issues: [], ...extra })
const table = (extra: object = {}) =>
  ({
    siruta: ['1', '2', '3', '4'], name: ['COMUNA UNU', 'COMUNA DOI', 'COMUNA TREI', 'COMUNA PATRU'],
    leader: [0, 1, 0, null], tied: [false, false, true, null], leaderVotes: ['60', '30', '10', null], valid: ['100', '0', '20', null],
    competitors: [{ kind: 'party', actorKey: null, label: 'PARTIDUL SOCIAL DEMOCRAT' }, { kind: 'list', actorKey: null, label: 'LISTA LOCALĂ' }, { kind: 'list', actorKey: null, label: 'ALTĂ LISTĂ' }, { kind: 'list', actorKey: null, label: 'ALIANȚA USR PLUS' }],
    unmatched: { count: 0, placeKeys: [] },
    qualityDefaults: [quality('leader'), quality('leaderVotes'), quality('valid')],
    qualityExceptions: [],
    ...extra,
  }) as unknown as ElectionUatTable
const pct = (share: number) => `${Math.round(100 * share)}%`

describe('who came first in each locality', () => {
  it('colours a locality by its leader, and leaves a tie and a missing place uncoloured', () => {
    const { rows, legend, without } = localityLeaders(table(), 'IS', pct)
    expect(rows.map((row) => [row.name, row.shade !== undefined, row.cells])).toEqual([
      ['Comuna Unu', true, ['PSD', '60%']],
      // No valid votes to divide by: the leader stands, the share is not made up.
      ['Comuna Doi', true, ['Lista Locală', '—']],
      ['Comuna Trei', false, ['egalitate', '—']],
      ['Comuna Patru', false, ['—', '—']],
    ])
    expect(legend.map(({ label, places }) => [label, places])).toEqual([['Lista Locală', 1], ['PSD', 1]])
    expect(without).toBe(2)
  })

  it('never colours an annulled contest, and gives no share over partial or defective counts', () => {
    const { rows } = localityLeaders(table({ qualityExceptions: [
      { placeIndex: 0, quality: quality('leader', { issues: ['CONTAINS_ANNULLED_CONTEST'] }) },
      { placeIndex: 1, quality: quality('leaderVotes', { completeness: 'partial', status: 'SUSPECT' }) },
    ] }), 'IS', pct)
    expect(rows[0]).toMatchObject({ cells: ['scrutin anulat', '—'] })
    expect(rows[0]?.shade).toBeUndefined()
    expect(rows[1]).toMatchObject({ cells: ['Lista Locală · date parțiale · defect cunoscut', '—'] })
  })

  it('gives two lists without a colour two greys, and an alliance its printed name', () => {
    const { rows, legend } = localityLeaders(table({ leader: [1, 2, 3, null], tied: [false, false, false, null] }), 'IS', pct)
    expect(new Set(rows.slice(0, 2).map((row) => row.shade)).size).toBe(2)
    expect(legend.map(({ label }) => label)).toContain('Alianța USR PLUS')
  })

  it('never shades two independents, or an independent and a list, alike, and folds the smallest lists into one row', () => {
    const names = ['LISTA A', 'LISTA B', 'LISTA C', 'LISTA D', 'LISTA E', 'ANA EXEMPLU', 'ION EXEMPLU']
    const { rows, legend } = localityLeaders(table({
      siruta: names.map((_, index) => String(index)), name: names.map((_, index) => `COMUNA ${index}`), leader: names.map((_, index) => index), tied: names.map(() => false),
      leaderVotes: names.map(() => '6'), valid: names.map(() => '10'), competitors: names.map((label, index) => ({ kind: index < 5 ? 'list' : 'independent', actorKey: null, label })),
    }), 'IS', pct)
    expect(new Set([0, 1, 2, 5, 6].map((index) => rows[index]?.shade)).size).toBe(5)
    expect(legend[legend.length - 1]).toMatchObject({ label: 'alte liste', places: 2 })
    expect(legend).toHaveLength(6)
  })

  it('says what the map leaves out and what is not checked', () => {
    const { notes } = localityLeaders(table({ unmatched: { count: 2, placeKeys: ['uat:8', 'uat:9'] }, qualityDefaults: [quality('leader', { status: 'UNCHECKED' })] }), 'IS', pct)
    expect(notes).toEqual(['Verificarea unora dintre cifre este incompletă.', expect.stringMatching(/^2 .*localități din date nu au loc pe harta de azi\.$/u)])
  })
})
