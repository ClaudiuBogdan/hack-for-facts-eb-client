import { describe, expect, it } from 'vitest'
import type { MayoraltyEdition } from './mayoralties'
import { mayoraltyRanking } from './mayoralty-ranking'

/** `stood` defaults to the lines that won: a line on the ballot that won nothing is listed in it explicitly. */
function edition(groups: Record<string, number>, unmatched = 0, stood: readonly string[] = []): MayoraltyEdition {
  const places: MayoraltyEdition['places'] = new Map()
  for (const [key, count] of Object.entries(groups)) {
    const winner = key === 'missing' ? null : {
      key, label: key === 'ind' ? 'Ana Exemplu' : key.toUpperCase(), families: key === 'usl' ? ['psd', 'pnl'] : [key],
    }
    for (let i = 0; i < count; i++) {
      places.set(String(places.size), { winner, name: 'Loc', county: 'CJ', winnerIssues: [], annulled: false, rankingWithheld: false })
    }
  }
  const winners = Object.keys(groups).filter(key => key !== 'missing')
  return { places, unmatched: new Set(Array.from({ length: unmatched }, (_, i) => 'old' + i)), stood: new Set([...winners, ...stood]), county: null }
}

describe('mayoraltyRanking', () => {
  it('reconciles all five editions by winner key, including missing places and alliances only once', () => {
    const editions = [
      edition({ psd: 10, ind: 1, missing: 1 }, 1),
      edition({ usl: 12, small: 1 }),
      edition({ psd: 9, small: 4 }),
      edition({ psd: 6, pnl: 5, tiny: 1, missing: 1 }),
      edition({ pnl: 10, small: 2, psd: 1 }),
    ]
    const { rows, others } = mayoraltyRanking({ editions })
    expect(rows.map(row => row.key)).toEqual(['pnl', 'psd', 'usl', 'ind', 'other', 'missing'])
    expect(rows.find(row => row.key === 'psd')?.counts).toEqual([10, null, 9, 6, 1])
    expect(rows.find(row => row.key === 'ind')?.label).toBe('Independenți')
    expect(rows.find(row => row.key === 'other')?.counts).toEqual([null, 1, 4, 1, 2])
    expect(others).toEqual([{ key: 'small', label: 'SMALL', total: 7 }, { key: 'tiny', label: 'TINY', total: 1 }])
    expect(rows.find(row => row.key === 'missing')?.counts).toEqual([2, 0, 0, 1, 0])
    editions.forEach((_, i) => expect(rows.reduce((sum, row) => sum + (row.counts[i] ?? 0), 0)).toBe(13))
  })

  it('shows 0 for a line on the ballot that won nothing, and „—" only for a line not on that ballot', () => {
    const { rows } = mayoraltyRanking({ editions: [
      edition({ psd: 10, small: 1 }, 0, ['pmp']),
      edition({ psd: 11 }, 0, ['pmp', 'small']),
      edition({ pmp: 12 }),
    ] })
    expect(rows.find(row => row.key === 'psd')?.counts).toEqual([10, 11, null])
    expect(rows.find(row => row.key === 'pmp')?.counts).toEqual([0, 0, 12])
    // „Alte liste": 0 when a pooled line stood and won nothing, „—" when none stood.
    expect(rows.find(row => row.key === 'other')?.counts).toEqual([1, 0, null])
    expect(rows.find(row => row.key === 'missing')?.counts).toEqual([0, 0, 0])
    expect(rows.map(row => row.key)).toEqual(['pmp', 'psd', 'other', 'missing'])
  })

  it('breaks ties by the most recent earlier count, then by name', () => {
    const { rows } = mayoraltyRanking({ editions: [
      edition({ pnl: 15 }), edition({}), edition({}), edition({ psd: 2, aur: 2, pnl: 1 }), edition({ psd: 10, pnl: 10, aur: 10 }),
    ] })
    expect(rows.map(row => row.key)).toEqual(['aur', 'psd', 'pnl', 'missing'])
  })
})
