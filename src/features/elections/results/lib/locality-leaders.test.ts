import { describe, expect, it } from 'vitest'
import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { localityLeaders } from './locality-leaders'

describe('who came first in each locality', () => {
  const table = {
    siruta: ['1', '2', '3', '4'], name: ['COMUNA UNU', 'COMUNA DOI', 'COMUNA TREI', 'COMUNA PATRU'],
    leader: [0, 1, 0, null], tied: [false, false, true, null], leaderVotes: ['60', '30', '10', null], valid: ['100', '0', '20', null],
    competitors: [{ kind: 'party', actorKey: null, label: 'PARTIDUL SOCIAL DEMOCRAT' }, { kind: 'list', actorKey: null, label: 'LISTA LOCALĂ' }],
  } as unknown as ElectionUatTable
  const pct = (share: number) => `${Math.round(100 * share)}%`

  it('colours a locality by its leader, and leaves a tie and a missing place uncoloured', () => {
    const { rows, legend } = localityLeaders(table, 'IS', pct)
    expect(rows.map((row) => [row.name, row.shade !== undefined, row.cells])).toEqual([
      ['Comuna Unu', true, ['PSD', '60%']],
      // No valid votes to divide by: the leader stands, the share is not made up.
      ['Comuna Doi', true, ['Lista Locală', '—']],
      ['Comuna Trei', false, ['egalitate', '—']],
      ['Comuna Patru', false, ['—', '—']],
    ])
    expect(legend.map(({ label, places }) => [label, places])).toEqual([['Lista Locală', 1], ['PSD', 1]])
  })
})
