import { describe, expect, it } from 'vitest'
import type { PlaceTalliesResponse } from '@/schemas/elections-results'
import { sirutaOfCui } from './cui-map'
import { BALLOT_ROOM, COMPARISONS, firstOf, identityContestKey, identityOf, isSiruta, placeBallotsOf, placeElections, placeLeadsOf, placeQuery, placeTurnoutsOf, placeVariables, shareIn, type PlaceIdentity } from './place'

const place = (siruta: string, countyCode: string, name: string) =>
  identityOf({ placeKey: `uat:${siruta}`, placeType: 'uat', name, countyCode, countyName: null, sirutaCode: siruta }, siruta) as PlaceIdentity

type Tally = NonNullable<PlaceTalliesResponse[string]>['tallies'][number]
const vote = (label: string, value: number, percent: string | null, kind: Tally['competitor']['kind'] = 'party', extra: Partial<Tally> = {}): Tally => ({
  measure: 'votes',
  allocationPhase: 'none',
  value: String(value),
  status: 'VERIFIED',
  issues: [],
  competitor: { kind, label },
  share: { percent },
  ...extra,
})

describe('the place’s identity', () => {
  it('reads three shapes from the place’s own 2024 mayor contest; the Capital’s is its general mayor’s', () => {
    expect(place('54975', 'CJ', 'MUNICIPIUL CLUJ-NAPOCA').shape).toBe('locality')
    expect(place('179169', 'B', 'SECTORUL 3').shape).toBe('sector')
    expect(place('179132', 'B', 'MUNICIPIUL BUCUREȘTI').shape).toBe('capital')
    expect(identityContestKey('54975')).toBe('ro:local:2024:2024-06-09:mayor:uat:54975')
    expect(identityContestKey('179132')).toBe('ro:local:2024:2024-06-09:general_mayor:uat:179132')
  })

  it('takes only digits as a SIRUTA, and no place without a county or a name', () => {
    expect([isSiruta('54975'), isSiruta('abc'), isSiruta(''), isSiruta('12345678'), isSiruta('0'), isSiruta('054975')]).toEqual([true, false, false, false, false, false])
    expect(identityOf({ placeKey: 'uat:1', placeType: 'uat', name: 'X', countyCode: null, countyName: null, sirutaCode: '1' }, '1')).toBeNull()
  })
})

describe('the place’s elections', () => {
  it('reads a locality’s own races, its county’s Parliament contests and the national ones, with the county and the country to compare', () => {
    const keys = placeElections(place('54975', 'CJ', 'CLUJ-NAPOCA')).map((election) => election.key)
    expect(keys).toEqual(expect.arrayContaining(['mayor2024', 'mayor2012', 'council2024', 'countyCouncil2024', 'chamber2024', 'chamber2024County', 'chamber2024Nation', 'p2025b', 'p2025bCounty', 'p2025bNation', 'eu2024County', 'eu2024Nation']))
    expect(keys).not.toContain('generalMayor2024')
    expect(keys.length).toBeLessThanOrEqual(50)
    for (const comparison of Object.values(COMPARISONS)) expect(keys).toEqual(expect.arrayContaining([...(comparison.county ? [comparison.county] : []), comparison.nation]))
  })

  it('reads a sector’s own races and the Capital’s races voted there', () => {
    const elections = placeElections(place('179169', 'B', 'SECTORUL 3'))
    expect(elections.find((election) => election.key === 'generalMayor2024')).toMatchObject({ scope: 'place', contest: 'ro:local:2024:2024-06-09:general_mayor:uat:179132' })
    expect(elections.map((election) => election.key)).not.toContain('countyCouncil2024')
  })

  it('reads the Capital at its county scope outside its own races, with only the country to compare', () => {
    const elections = placeElections(place('179132', 'B', 'MUNICIPIUL BUCUREȘTI'))
    expect(elections.find((election) => election.key === 'chamber2024')?.scope).toBe('county')
    expect(elections.find((election) => election.key === 'generalMayor2024')?.scope).toBe('place')
    expect(elections.map((election) => election.key).filter((key) => key.endsWith('County'))).toEqual([])
    expect(elections.map((election) => election.key)).toContain('p2025bNation')
  })

  it('puts the place and its county in the request’s variables, and reads the country’s Chamber as its aggregate', () => {
    const cluj = place('54975', 'CJ', 'CLUJ-NAPOCA')
    expect(placeVariables(cluj)).toEqual({ place: 'uat:54975', county: 'county:CJ' })
    const query = placeQuery('Q', placeElections(cluj), 'race { tied }')
    expect(query).toContain('scopeKey: $place')
    expect(query).toMatch(/chamber2024Nation: electionResult\(occurrenceKey: "ro:parliamentary:2024:2024-12-01", office: "chamber", scopeKey: "national"\) /u)
  })
})

describe('the folds', () => {
  it('keeps the counts as served, the rate only where served, the race null where it is not computed', () => {
    const turnouts = placeTurnoutsOf({
      mayor2020: { turnout: [{ measure: 'registered', value: '1861', status: 'VERIFIED', issues: [], includesDiaspora: null }], participation: null, race: null },
      p2025b: { turnout: [{ measure: 'voted', value: '750', status: 'VERIFIED', issues: [], includesDiaspora: null }], participation: { percent: '42.54' }, race: { tied: false } },
      eu2019: null,
    })
    expect(turnouts['mayor2020']).toMatchObject({ registered: 1861, voted: null, rate: null, race: null })
    expect(turnouts['p2025b']?.rate).toBeCloseTo(0.4254)
    expect(turnouts['eu2019']).toBeNull()
  })

  it('retains place-specific coverage and race issues even when the count rows are absent', () => {
    const raw = { turnout: [], participation: null, race: { tied: true, issues: ['EXAMPLE_RACE'] }, coverage: [{ issues: ['EXAMPLE_COVERAGE'] }] }
    const result = placeTurnoutsOf({ mayor2012: raw }).mayor2012
    expect(result?.issues).toEqual(expect.arrayContaining(['EXAMPLE_COVERAGE', 'EXAMPLE_RACE']))
    expect(result).toMatchObject({ voted: null, registered: null, rate: null })
  })

  it('takes each share as the API serves it, never from the rows returned, and keeps one it leaves out as missing', () => {
    const ballots = placeBallotsOf({
      // The rows cover 900 of 1,000 valid votes: the API's 45% stands, not 450 / 900.
      mayor2024: { tallies: [vote('NUME DE PE BULETIN', 450, '45.00', 'independent'), vote('PARTIDUL SOCIAL DEMOCRAT', 450, '45.00', 'party')] },
      mayor2020: { tallies: [vote('LISTA', 10, null, 'list', { issues: ['INCOMPLETE_BALLOT_ROSTER'] })] },
    })
    expect(ballots['mayor2024']?.contenders.map((row) => row.share)).toEqual([0.45, 0.45])
    expect(ballots['mayor2020']).toMatchObject({ incomplete: true, contenders: [{ share: null }] })
  })

  it('names an independent as on the ballot and a party’s candidate by the party; joins only a party’s own rows', () => {
    const ballots = placeBallotsOf({
      council2024: {
        tallies: [
          vote('PARTIDUL SOCIAL DEMOCRAT', 300, '30.00', 'party'),
          vote('PSD', 100, '10.00', 'party', { status: 'SUSPECT' }),
          vote('ALIANȚA X', 50, '5.00', 'list'),
        ],
      },
      chamber2016: null,
    })
    expect(ballots['council2024']?.contenders.map((row) => [row.name, row.votes, row.share, row.suspect, row.list])).toEqual([
      ['PSD', 400, 0.4, true, false],
      ['Alianța X', 50, 0.05, false, true],
    ])
    expect(ballots['chamber2016']).toBeNull()
  })

  it('names and colours a list as the contest page does: a list by its short name, one that a party joined under another name by its own', () => {
    const ballots = placeBallotsOf({
      council2024: {
        tallies: [
          vote('UNIUNEA DEMOCRATĂ MAGHIARĂ DIN ROMÂNIA', 300, '30.00', 'list'),
          vote('ALIANȚA USR PLUS', 200, '20.00', 'list'),
          vote('ALIANȚA ELECTORALĂ PSD PNL', 100, '10.00', 'list'),
        ],
      },
    })
    expect(ballots['council2024']?.contenders.map((row) => [row.name, row.line, row.list, row.full])).toEqual([
      ['UDMR', 'udmr', true, 'Uniunea Democrată Maghiară din România'],
      ['Alianța USR PLUS', 'usr', true, undefined],
      ['PSD + PNL', 'psdpnl', true, 'Alianța Electorală PSD PNL'],
    ])
  })

  it('marks several independents counted together: they are no contestant, whatever the source labels them', () => {
    const ballots = placeBallotsOf({
      chamber2024Nation: { tallies: [vote('~independent', 500, '50.00', 'independents_bucket'), vote('~independent', 200, '20.00', 'independent'), vote('PARTIDUL SOCIAL DEMOCRAT', 300, '30.00', 'party')] },
    })
    expect(ballots['chamber2024Nation']?.contenders.map((row) => [row.votes, row.line, row.bucket, row.full])).toEqual([
      [500, 'ind', true, undefined],
      [300, 'psd', undefined, 'Partidul Social Democrat'],
      [200, 'ind', undefined, undefined],
    ])
  })

  it('compares a party only with its own row, never with an alliance standing in for it', () => {
    const ballots = placeBallotsOf({
      now: { tallies: [vote('UNIUNEA SALVAȚI ROMÂNIA', 30, '30.00', 'party')] },
      alliance: { tallies: [vote('ALIANȚA USR PLUS', 31, '31.00', 'list')] },
      own: { tallies: [vote('USR', 20, '20.00', 'party')] },
    })
    const usr = ballots['now']?.contenders[0]
    expect(usr && shareIn(ballots['alliance'], usr)).toBeUndefined()
    expect(usr && shareIn(ballots['own'], usr)).toBeCloseTo(0.2)
    // Nor where the source types the alliance as a party: its label says what it is.
    const typed = placeBallotsOf({ own: { tallies: [vote('ALIANȚA USR PLUS', 31, '31.00', 'party'), vote('USR', 20, '20.00', 'party')] } })['own']
    expect(typed?.contenders.map((row) => [row.name, row.votes, row.list])).toEqual([['Alianța USR PLUS', 31, true], ['USR', 20, false]])
    expect(usr && shareIn(typed, usr)).toBeCloseTo(0.2)
    // The other way round: a list on the party's line is not the party either.
    const alliance = ballots['alliance']?.contenders[0]
    expect(alliance && shareIn(ballots['own'], alliance)).toBeUndefined()
    expect(alliance && shareIn(ballots['now'], alliance)).toBeUndefined()
  })
})

describe('the CUI table', () => {
  const csv = 'cui,natcode\n4305857,54975\n4420465,179169\n4288110,CJ\n'
  it('joins a city hall’s CUI to its SIRUTA, and finds no place for a county’s row or an unknown CUI', () => {
    expect(sirutaOfCui(csv, '4305857')).toBe('54975')
    expect(sirutaOfCui(csv, '4420465')).toBe('179169')
    expect(sirutaOfCui(csv, '4288110')).toBeNull()
    expect(sirutaOfCui(csv, '1')).toBeNull()
  })
})

it('selects historical ballots at the requested SIRUTA and local questions only in their jurisdictions', () => {
  const all = (siruta: string, county: string) => placeElections(place(siruta, county, 'Exemplu'))
  const ordinary = all('54975', 'CJ')
  const history = ['p2000a','p2000b','p2014a','p2014b','p2019a','eu2007','eu2009','eu2014','r2003','r2007a','r2007b','r2009a','r2009b','r2012','r2018','r2019a','r2019b']
  expect(ordinary.filter(e => e.scope === 'place').map(e => e.key)).toEqual(expect.arrayContaining(history))
  expect(ordinary.find(e => e.key === 'r2007b')?.occurrence).toBe('ro:referendum:2007:2007-11-25:2007-11-25')
  expect(ordinary.some(e => e.key === 'r2026' || e.key.startsWith('r2024'))).toBe(false)
  expect(all('119386','MS').find(e => e.key === 'r2026')?.contest).toBe('ro:referendum:2026:2026-06-14:2026-06-14:referendum:q1:uat:119386')
  for (const siruta of ['179132', '179169']) {
    expect(all(siruta,'B').filter(e => e.key.startsWith('r2024')).map(e => [e.scope, e.contest])).toEqual([1,2,3].map(q => ['place', 'ro:referendum:2024:2024-11-24:referendum:q'+q+':uat:179132']))
  }
})

it('shows a printed candidate beside the party only on a single-seat ballot', () => {
  const named = vote('PARTIDUL SOCIAL DEMOCRAT', 5, null, 'party', { candidate: { label: 'ANA EXEMPLU' } })
  const raw = { tallies: [named] }
  const ballots = placeBallotsOf({ mayor2024: raw, generalMayor2024: raw, p2019a: raw, council2024: raw, mayor2020: { tallies: [{ ...named, candidate: null }] } })
  for (const key of ['mayor2024', 'generalMayor2024', 'p2019a']) expect(ballots[key]?.contenders[0].name).toBe('Ana Exemplu · PSD')
  const alliance = { ...named, competitor: { kind: 'list' as const, label: 'ALIANȚA USR PLUS' } }
  expect(placeBallotsOf({ mayor2016: { tallies: [alliance] } }).mayor2016?.contenders[0].name).toBe('Ana Exemplu · Alianța USR PLUS')
  // A list with a short name of its own carries it here too, as on the contest page.
  const usl = { ...named, competitor: { kind: 'list' as const, label: 'UNIUNEA SOCIAL LIBERALĂ' } }
  expect(placeBallotsOf({ mayor2012: { tallies: [usl] } }).mayor2012?.contenders[0]).toMatchObject({ name: 'Ana Exemplu · USL', full: 'Ana Exemplu · Uniunea Social Liberală' })
  const independent = { ...named, competitor: { kind: 'independent' as const, label: 'ANA EXEMPLU' } }
  const alone = placeBallotsOf({ mayor2012: { tallies: [independent] } }).mayor2012?.contenders[0]
  expect(alone?.name).toBe('Ana Exemplu')
  expect(alone?.full).toBeUndefined()
  expect(ballots.council2024?.contenders[0].name).toBe('PSD')
  expect(ballots.mayor2020?.contenders[0].name).toBe('PSD')
})

it.each([
  ['2012', '2012-06-24', ['102419', '108268', '12509', '153909', '41471', '60482']],
  ['2016', '2016-06-19', ['158779', '50399']],
  ['2020', '2020-10-11', ['34262', '151996', '158010']],
  ['2020', '2021-01-24', ['51056']],
  ['2024', '2024-06-23', ['6468', '116046']],
  ['2024', '2024-07-07', ['63286']],
] as const)('uses the %s deciding ballot on %s', (year, date, codes) => {
  for (const code of codes) {
    const elections = placeElections(place(code, 'CJ', 'Exemplu'))
    expect(elections.find(e => e.key === 'mayor' + year)?.contest).toBe(`ro:local:${year}:${date}:mayor:uat:${code}`)
  }
})

it('retains the annulment and drops the race for the earlier count', () => {
  const count = { contest: { status: 'annulled' }, turnout: [], participation: null, race: { tied: false } }
  expect(placeTurnoutsOf({ mayor2024FirstDay: count }).mayor2024FirstDay).toMatchObject({ annulled: true, race: null })
})

describe('the first place of a ballot', () => {
  const cluj = place('54975', 'CJ', 'CLUJ-NAPOCA')
  const election = (key: string) => placeElections(cluj).find((entry) => entry.key === key)!
  const counted = { participation: null, turnout: [] }
  const person = (label: string, value: number, percent: string | null, extra: Partial<Tally> = {}) => vote('PARTIDUL NAȚIONAL LIBERAL', value, percent, 'party', { candidate: { label }, ...extra })
  /** What the page may say of one ballot: its first place, or nothing. */
  const first = (key: string, tallies: Tally[], result: { readonly race: { readonly tied: boolean } | null; readonly contest?: { readonly status: string } }) =>
    firstOf({ election: election(key), ballot: placeBallotsOf({ [key]: { tallies } })[key], turnout: placeTurnoutsOf({ [key]: { ...counted, ...result } })[key] })

  it('is the largest of a counted race, under the name the page prints', () => {
    expect(first('mayor2024', [person('ION AL DOILEA', 5, '40'), person('ANA EXEMPLU', 7, '60')], { race: { tied: false } })).toMatchObject({ name: 'Ana Exemplu · PNL', votes: 7, share: 0.6 })
  })

  it.each([
    ['an annulled ballot, which keeps its votes', 'p2024', {}, { race: { tied: false }, contest: { status: 'annulled' } }],
    ['a list of contestants the source cannot complete', 'mayor2016', { issues: ['INCOMPLETE_BALLOT_ROSTER'] }, { race: { tied: false } }],
    ['a race the server does not compute', 'mayor2020', {}, { race: null }],
    ['a tie', 'mayor2020', {}, { race: { tied: true } }],
    ['a referendum', 'r2019a', {}, { race: { tied: false } }],
  ] as const)('is not named for %s', (_why, key, extra, result) => {
    expect(first(key, [person('ANA EXEMPLU', 7, '60', extra as Partial<Tally>), person('ION AL DOILEA', 5, '40', extra as Partial<Tally>)], result)).toBeUndefined()
  })

  it('is not named where several independents counted together have the most votes: no one of them is first', () => {
    expect(first('council2024', [vote('~independent', 7, '60', 'independents_bucket'), vote('PARTIDUL NAȚIONAL LIBERAL', 5, '40')], { race: { tied: false } })).toBeUndefined()
  })

  it('has no share where the source gives none, and an independent under the ballot\'s own label', () => {
    expect(first('mayor2024', [vote('ANA EXEMPLU', 7, null, 'independent')], { race: { tied: false } })).toMatchObject({ name: 'Ana Exemplu', votes: 7, share: null })
  })
})

describe('a ballot as the server\'s page gets it', () => {
  const cluj = place('54975', 'CJ', 'CLUJ-NAPOCA')
  const NAMES = ['ANA EXEMPLU', 'ION AL DOILEA', 'MARIA A TREIA', 'VLAD AL PATRULEA', 'ALTUL EXEMPLU']
  const votes = (rows: number, extra: Partial<Tally> = {}) => NAMES.slice(0, rows).map((name, i) => vote(name, 50 - 10 * i, String(50 - 10 * i), 'independent', extra))
  const leadsOf = (tallies: Readonly<Record<string, Tally[] | null>>, result: object = {}) =>
    placeLeadsOf({
      place: cluj,
      ballots: placeBallotsOf(Object.fromEntries(Object.entries(tallies).map(([key, rows]) => [key, rows && { tallies: rows }]))),
      turnouts: placeTurnoutsOf(Object.fromEntries(Object.keys(tallies).map((key) => [key, { participation: null, turnout: [], race: { tied: false }, ...result }]))),
    })
  const room = (...args: Parameters<typeof leadsOf>) => Object.values(leadsOf(...args))[0]?.room

  it('has a room by the rows it draws and the notes under them, on a phone and from `sm`', () => {
    const { shareBarsRow: row, shareBarsGap: gap, votesRow, votesGap, incompleteNote, raceNote, tieNote, sharesNote, comparison } = BALLOT_ROOM
    const high = (...parts: (readonly [number, number])[]) => [0, 1].map((screen) => parts.reduce((sum, part) => sum + part[screen as 0 | 1], 0))
    expect(room({ mayor2024: votes(1) })).toEqual(high(row))
    expect(room({ mayor2024: votes(3) })).toEqual(high(row, gap, row, gap, row))
    // Four of a mayor's ballot, however many stood.
    expect(room({ mayor2024: votes(5) })).toEqual(room({ mayor2024: votes(4) }))
    expect(room({ mayor2016: votes(1, { issues: ['INCOMPLETE_BALLOT_ROSTER'] }) })).toEqual(high(row, incompleteNote))
    expect(room({ mayor2020: votes(1) }, { race: null })).toEqual(high(row, raceNote))
    expect(room({ mayor2020: votes(2) }, { race: { tied: true } })).toEqual(high(row, gap, row, tieNote))
    expect(room({ mayor2020: votes(2, { share: null }) })).toEqual(high(votesRow, votesGap, votesRow, sharesNote))
    expect(room({ p2025b: votes(1), p2025bNation: votes(2) })).toEqual(high(row, comparison))
    // The note of an annulled ballot stands outside the room; a referendum has answers, not bars.
    expect(room({ p2024: votes(1) }, { contest: { status: 'annulled' } })).toEqual(high(row))
    expect(leadsOf({ r2019a: votes(2) })).toEqual({ r2019a: { first: null } })
  })

  it('names nobody but the first place: no other contestant, and nobody who is first in the county or the country', () => {
    const others = { p2025bCounty: votes(5).slice(1), p2025bNation: votes(5).slice(2), chamber2020: votes(5).slice(3) }
    const leads = leadsOf({ mayor2024: votes(5), p2025b: votes(2), ...others })
    expect(Object.keys(leads).sort()).toEqual(['mayor2024', 'p2025b'])
    expect(leads['mayor2024']?.first).toEqual({ name: 'Ana Exemplu', votes: 50, share: 0.5, line: 'ind' })
    expect(leadsOf({ mayor2020: votes(5) }, { race: null })['mayor2020']?.first).toBeNull()
    expect(JSON.stringify([leads, leadsOf({ mayor2020: votes(5) }, { race: null })])).not.toMatch(/doilea|treia|patrulea|altul/iu)
  })

  it('is null where the source has no votes, and tells the turnout the page does not have yet', () => {
    const turnout = [{ measure: 'voted', value: '723', status: 'VERIFIED', issues: [], includesDiaspora: false }]
    const leads = leadsOf({ p2000b: null, p2000a: votes(1), mayor2024: votes(1) }, { turnout })
    expect(leads['p2000b']).toBeNull()
    expect(leads).not.toHaveProperty('p2019a')
    expect(leads['p2000a']?.turnout).toEqual({ rate: null, voted: 723 })
    expect(leads['mayor2024']).not.toHaveProperty('turnout')
  })
})
