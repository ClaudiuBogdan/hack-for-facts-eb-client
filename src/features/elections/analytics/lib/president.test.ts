import { describe, expect, it } from 'vitest'
import { president2025Of } from './president'

const vote = (label: string, value: number, kind = 'independent', actorKey: string | null = null) => ({
  measure: 'votes',
  allocationPhase: 'none',
  value: String(value),
  status: 'VERIFIED',
  issues: [],
  competitor: { kind, actorKey, label },
})

describe('president2025Of', () => {
  it('uses the served share even when reported rows do not sum to valid votes', () => {
    const result = president2025Of({ counties: { total: 0, hasMore: false, items: [] }, r2: null,
      r1: { tallies: [{ ...vote('ION EXEMPLU', 4), share: { percent: '33.33', denominator: '12' } }] },
    } as never)
    expect(result.rounds[0]?.candidates[0]?.share).toBeCloseTo(0.3333, 8)
  })

  it('ranks each round’s candidates by votes, their shares of the round’s valid votes', () => {
    const result = president2025Of({
      r1: { tallies: [vote('B', 300), vote('A', 700)] },
      r2: null,
      counties: { total: 0, hasMore: false, items: [] },
    } as never)
    expect(result.rounds[0]?.candidates.map((candidate) => [candidate.label, candidate.share])).toEqual([
      ['A', 0.7],
      ['B', 0.3],
    ])
    expect(result.rounds[0]?.verified).toBe(true)
    expect(result.rounds[1]).toBeNull()
  })

  it('names an independent as on the ballot and a party’s candidate by the party’s short name', () => {
    const result = president2025Of({
      r1: { tallies: [vote('PARTIDUL SOCIAL DEMOCRAT', 300, 'party', 'partidul-social-democrat'), vote('A', 700)] },
      r2: null,
      counties: { total: 0, hasMore: false, items: [] },
    } as never)
    expect(result.rounds[0]?.candidates.map((candidate) => [candidate.label, candidate.line])).toEqual([
      ['A', 'ind'],
      ['PSD', 'psd'],
    ])
  })

  it('writes a served name as a reader does, party acronyms kept', () => {
    const result = president2025Of({
      r1: { tallies: [vote('CĂLIN GEORGESCU', 700), vote('ALIANȚA PNL-PC BIHOR', 300, 'list')] },
      r2: null,
      counties: { total: 0, hasMore: false, items: [] },
    } as never)
    expect(result.rounds[0]?.candidates.map((candidate) => candidate.label)).toEqual(['Călin Georgescu', 'Alianța PNL-PC Bihor'])
  })

  it('reads a county’s leader and a tie, and leaves a county without votes out', () => {
    const result = president2025Of({
      r1: null,
      r2: null,
      counties: {
        total: 3,
        hasMore: false,
        items: [
          { place: { countyCode: 'CJ' }, tallies: [vote('A', 60), vote('B', 40)] },
          { place: { countyCode: 'B' }, tallies: [vote('A', 50), vote('B', 50)] },
          { place: { countyCode: 'AB' }, tallies: [] },
        ],
      },
    } as never)
    expect(result.counties.map((county) => [county.code, county.first.label, county.tied])).toEqual([
      ['CJ', 'A', false],
      ['B', 'A', true],
    ])
  })
})
