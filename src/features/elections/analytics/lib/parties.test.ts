import { describe, expect, it } from 'vitest'
import type { ElectionResultTally, PartyResultsResponse } from '@/schemas/elections-results'
import { changesOf, namedLinesOf, partyLinesOf, partyResultsOf, seatedLinesOf, seatsOf, shareOf } from './parties'

type Competitor = ElectionResultTally['competitor']
const party = (actorKey: string): Competitor => ({ kind: 'party', actorKey, label: actorKey.toUpperCase() })
const list = (label: string): Competitor => ({ kind: 'list', actorKey: null, label })
const votes = (competitor: Competitor, value: number, patch: Partial<ElectionResultTally> = {}): ElectionResultTally => ({
  measure: 'votes',
  allocationPhase: 'none',
  value: String(value),
  status: 'VERIFIED',
  issues: [],
  competitor,
  ...patch,
})
const seats = (competitor: Competitor, value: number): ElectionResultTally => ({ ...votes(competitor, value), measure: 'mandates', allocationPhase: 'final' })

const PSD = party('partidul-social-democrat')
const PNL = party('partidul-national-liberal')
const USR = party('uniunea-salvati-romania')
const SOS = party('partidul-s-o-s-romania')
const PMP = party('partidul-miscarea-populara')
const MINORITY: Competitor = { kind: 'minority_org', actorKey: 'asociatia-liga-albanezilor', label: 'LIGA ALBANEZILOR' }

const RAW: PartyResultsResponse = {
  c2020: {
    tallies: [
      votes(PSD, 300, { status: 'UNCHECKED', issues: ['OFFICIAL_TOTAL_DIFFERS'] }),
      votes(list('ALIANȚA USR PLUS'), 150),
      votes(PMP, 40),
      votes(party('partidul-ecologist-roman'), 10),
      seats(PSD, 110),
      seats(list('ALIANȚA USR PLUS'), 55),
      seats(MINORITY, 18),
    ],
  },
  s2020: null,
  c2024: { tallies: [votes(PSD, 220), votes(USR, 120), votes(SOS, 80), votes(PNL, 20), seats(PSD, 86), seats(USR, 40), seats(SOS, 28)] },
  s2024: { tallies: [votes(PSD, 10)] },
  eu2024: { tallies: [votes(list('ALIANȚA ELECTORALĂ PSD PNL'), 480), votes(list('ALIANȚA AUR'), 150), votes(SOS, 50), votes({ kind: 'independent', actorKey: null, label: '~independent' }, 20)] },
  lc2024: { tallies: [votes(PSD, 30, { issues: ['MISSING_SCOPE:county:B'] }), votes(PNL, 20), seats(PSD, 16000)] },
}

describe('partyResultsOf', () => {
  const results = partyResultsOf(RAW)

  it('folds each election into lines with its whole, its missing counties and whether every row is verified', () => {
    expect(results.c2020?.whole).toBe(500)
    expect(results.c2020?.votes.map((row) => row.line)).toEqual(['psd', 'usr', 'pmp', 'other'])
    expect(results.c2020?.verified).toBe(false)
    expect(results.c2020?.differs).toEqual(['psd'])
    expect(results.c2024?.verified).toBe(true)
    expect(results.lc2024?.missingVotes).toEqual(['B'])
    expect(results.lc2024?.missingSeats).toEqual([])
    expect(results.s2020).toBeNull()
  })

  it('keeps no seats for an election that serves none (European 2024): absent, never zero', () => {
    expect(results.eu2024?.seats).toBeNull()
    expect(seatsOf(results.eu2024, 'aur')).toBeNull()
  })

  it('distinguishes printed zero seats and a complete allocation for positive vote rows', () => {
    const read = (tallies: ElectionResultTally[]) => partyResultsOf({ ...RAW, c2024: { tallies } }).c2024
    const complete = [votes(PSD, 10), votes(PNL, 1), votes(USR, 0), seats(PSD, 1), seats(PNL, 0)]
    expect(seatsOf(read(complete), 'pnl')).toBe(0)
    expect(seatsOf(read(complete), 'usr')).toBe(0)
    const folded = [...complete, votes(list('ALIANȚA USR PLUS'), 5)]
    expect(seatsOf(read(folded), 'usr')).toBeNull()
    expect(seatsOf(read([...folded, seats(USR, 0)]), 'usr')).toBeNull()
    expect(seatsOf(read([...folded, seats(USR, 0), seats(list('ALIANȚA USR PLUS'), 2)]), 'usr')).toBe(2)
  })

  it('does not borrow a valid-vote denominator from a different counted population', () => {
    const tallies = [
      { ...votes(PSD, 40), share: { percent: '20.00', denominator: '200' } },
      { ...votes(USR, 10), share: null }, // This row lacks a comparable valid-vote denominator.
      { ...votes(list('ALIANȚA USR PLUS'), 30), share: { percent: '15.00', denominator: '200' } },
    ]
    const ballot = partyResultsOf({ ...RAW, c2024: { tallies } }).c2024
    expect(shareOf(ballot, 'psd')).toEqual({ value: 0.2, basis: 'published' })
    expect(shareOf(ballot, 'usr')).toEqual({ value: 0.5, basis: 'reported' })
  })

  it('orders by votes and compares both years on reported votes if any compared line lacks a qualified share', () => {
    const served = { percent: '20.00', denominator: '200' }
    const results = partyResultsOf({
      ...RAW,
      c2020: { tallies: [votes(PSD, 40, { share: served }), votes(USR, 40, { share: served })] },
      c2024: { tallies: [votes(PSD, 40, { share: served }), votes(USR, 10), votes(list('ALIANȚA USR PLUS'), 30)] },
    })
    expect(namedLinesOf(results)).toEqual(['psd', 'usr'])
    expect(changesOf(results.c2020, results.c2024, ['psd', 'usr'], 'share')?.rows.map((row) => row.delta)).toEqual([0, 0])
  })

  it('uses the published percent for one row and a common valid denominator for grouped votes', () => {
    const tallies = [
      { ...votes(PSD, 2), share: { percent: '9.52', denominator: '21' } },
      { ...votes(USR, 3), share: { percent: '14.29', denominator: '21' } },
      { ...votes(list('ALIANȚA USR PLUS'), 4), share: { percent: '19.05', denominator: '21' } },
    ]
    const ballot = partyResultsOf({ ...RAW, c2024: { tallies } }).c2024
    expect(shareOf(ballot, 'psd')?.value).toBeCloseTo(0.0952, 8)
    expect(shareOf(ballot, 'usr')?.value).toBeCloseTo(7 / 21, 8)
  })

  it('reads a share from the vote rows, and a line with no row as missing', () => {
    expect(shareOf(results.c2020, 'psd')?.value).toBeCloseTo(0.6)
    expect(shareOf(results.c2020, 'usr')?.value).toBeCloseTo(0.3)
    expect(shareOf(results.eu2024, 'aur')?.value).toBeCloseTo(0.214, 3)
    expect(shareOf(results.eu2024, 'psd')).toBeNull()
    expect(shareOf(results.c2020, 'sos')).toBeNull()
    expect(shareOf(null, 'psd')).toBeNull()
  })

  it('keeps an absent seat row unknown in a partial allocation', () => {
    expect(seatsOf(results.c2020, 'psd')).toBe(110)
    expect(seatsOf(results.c2020, 'pmp')).toBeNull()
    expect(seatsOf(results.c2020, 'sos')).toBeNull()
    // The minorities have 18 seats, but another competitor on this line has no final row.
    expect(seatsOf(results.c2020, 'other')).toBeNull()
  })
})

describe('partyLinesOf', () => {
  it('names the lines with at least 3% at the Chamber in either year, the largest in 2024 first', () => {
    expect(partyLinesOf(partyResultsOf(RAW))).toEqual(['psd', 'usr', 'sos', 'pnl', 'pmp'])
  })
})

describe('changesOf', () => {
  it('draws a change only for a line both elections name, and lists the ones only one names', () => {
    const results = partyResultsOf(RAW)
    const share = changesOf(results.c2020, results.c2024, partyLinesOf(results), 'share')
    if (!share) throw new Error('both elections are served')
    expect(share.rows.map((row) => row.line)).toEqual(['usr', 'psd'])
    expect(share.rows[0]?.delta).toBeCloseTo(120 / 440 - 0.3, 6)
    expect(share.rows[1]?.delta).toBeCloseTo(0.5 - 0.6, 6)
    expect(share.before).toEqual(['pmp'])
    expect(share.after).toEqual(['sos', 'pnl'])
    const seatsChange = changesOf(results.c2020, results.c2024, partyLinesOf(results), 'seats')
    expect(seatsChange?.rows).toEqual([
      { line: 'usr', delta: -15, suspect: false },
      { line: 'psd', delta: -24, suspect: false },
    ])
  })

  it('draws no change when either election lacks the measure: a missing year is not a change in who ran', () => {
    const results = partyResultsOf(RAW)
    expect(changesOf(null, results.c2024, ['psd'], 'share')).toBeNull()
    expect(changesOf(results.c2024, results.eu2024, ['psd'], 'seats')).toBeNull()
  })

  it('marks a change whose figures have a SUSPECT row', () => {
    const results = partyResultsOf({ ...RAW, c2024: { tallies: [votes(PSD, 220, { status: 'SUSPECT' }), votes(USR, 120)] } })
    expect(changesOf(results.c2020, results.c2024, ['psd', 'usr'], 'share')?.rows.map((row) => [row.line, row.suspect])).toEqual([
      ['usr', false],
      ['psd', true],
    ])
  })
})

describe('the figures band’s counts', () => {
  it('counts every named line with seats, below the charts’ floor too, and never the minorities', () => {
    const UDMR: Competitor = { kind: 'minority_org', actorKey: 'uniunea-democrata-maghiara-din-romania', label: 'UDMR' }
    const results = partyResultsOf({ ...RAW, c2024: { tallies: [...(RAW.c2024?.tallies ?? []), votes(UDMR, 5), seats(UDMR, 1), votes(MINORITY, 2), seats(MINORITY, 19)] } })
    // UDMR has about 1% here: under the charts' floor, still a line with seats.
    expect(partyLinesOf(results)).not.toContain('udmr')
    expect(namedLinesOf(results)).toContain('udmr')
    expect(namedLinesOf(results)).not.toContain('other')
    expect(seatedLinesOf(results.c2024)).toBe(4)
    expect(seatedLinesOf(results.eu2024)).toBeNull()
  })
})
