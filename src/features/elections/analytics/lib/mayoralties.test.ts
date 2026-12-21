import { describe, expect, it } from 'vitest'
import type { MayorTable } from '@/schemas/election-uat-table'
import { electionUatTableSchema, mayorTableSchema } from '@/schemas/election-uat-table'
import { compareMayoralties, keptShare, mayoraltyEditions, mayorFlows, resolveMayoraltyEdition } from './mayoralties'

const competitors: MayorTable['competitors'] = [
  { kind: 'list', actorKey: null, label: 'PARTIDUL SOCIAL DEMOCRAT' },
  { kind: 'party', actorKey: 'partidul-social-democrat', label: 'PSD' },
  { kind: 'party', actorKey: 'partidul-national-liberal', label: 'PNL' },
  { kind: 'independent', actorKey: null, label: 'ANA EXEMPLU' },
  { kind: 'list', actorKey: null, label: 'ALIANȚA LOCALĂ EXEMPLU' },
  { kind: 'list', actorKey: null, label: 'PARTIDUL EXEMPLU' },
  { kind: 'list', actorKey: null, label: 'Partidul-Exemplu' },
  { kind: 'party', actorKey: 'partid-nou', label: 'Partidul Nou' },
]
const quality = (column: string, issues: string[] = []): MayorTable['qualityDefaults'][number] => ({ column, issues, status: 'VERIFIED', completeness: 'complete', finality: 'final', coverageState: 'usable' })
const annulled = ['CONTAINS_ANNULLED_CONTEST']
function day(date: string, indices: (number | null)[], overrides: Partial<MayorTable> = {}): MayorTable {
  const year = date.slice(0, 4)
  return {
    occurrenceKey: `ro:local:${year}:${date}`, office: 'mayor', publicationId: year, requestedCountyCode: null,
    siruta: indices.map((_, i) => String(i + 1)), countyCode: indices.map(() => 'CJ'), name: indices.map((_, i) => `Loc ${i + 1}`),
    competitors, awarded: indices, leader: indices, tied: indices.map((i) => i === null ? null : false),
    qualityDefaults: [quality('awarded'), quality('leader')], qualityExceptions: [], unmatched: { count: 0, placeKeys: [] }, ...overrides,
  }
}

describe('the 2020 mayoralty edition', () => {
  const keys = ['ro:local:2020:2020-09-27', 'ro:local:2020:2020-10-11', 'ro:local:2020:2021-01-24']
  const siruta = ['34262', '151996', '158010', '51056', '54975', '6', '7']
  const empty = siruta.map(() => null)
  const absent = { ...quality('awarded', ['MEASURE_NOT_IN_INPUT']), completeness: null, finality: null, coverageState: 'absent' } as const
  const finalLeader = quality('leader', ['HISTORICAL_UAT_BOUNDARIES'])
  const roster = { siruta, publicationId: '66', awarded: empty, qualityDefaults: [absent, finalLeader] }
  const september = day('2020-09-27', [1, 1, 1, 1, 1, 2, 1], {
    ...roster, tied: [true, true, true, false, false, false, true], qualityExceptions: [
      { placeIndex: 3, quality: quality('leader', annulled) },
      { placeIndex: 5, quality: { ...finalLeader, finality: 'provisional' } },
    ],
  })
  const october = day('2020-10-11', [2, 2, 2, null, null, null, null], {
    ...roster, qualityDefaults: [absent, { ...absent, column: 'leader' }],
    qualityExceptions: [0, 1, 2].map((placeIndex) => ({ placeIndex, quality: finalLeader })),
  })
  const january = day('2021-01-24', empty, {
    ...roster, occurrenceKey: keys[2], qualityDefaults: october.qualityDefaults,
    qualityExceptions: [{ placeIndex: 3, quality: quality('leader', ['INCOMPLETE_BALLOT_ROSTER']) }],
  })
  const edition = [september, october, january]
  const earlier = [day('2016-06-05', siruta.map(() => 0), { siruta })]
  const later = [day('2024-06-09', siruta.map(() => 2), { siruta })]

  it('carries the boundary issue from the decisive leader in either edition', () => {
    const runoffRoster = { siruta: ['34262'], qualityDefaults: [quality('awarded', ['HISTORICAL_UAT_BOUNDARIES']), finalLeader] }
    const general = day('2020-09-27', [1], runoffRoster)
    const runoff = day('2020-10-11', [2], { ...runoffRoster, qualityExceptions: [{ placeIndex: 0, quality: quality('leader') }] })
    expect(compareMayoralties([general, runoff], later).issues).toEqual([])
    const historicalRunoff = { ...runoff, qualityDefaults: [quality('leader')], qualityExceptions: [{ placeIndex: 0, quality: finalLeader }] }
    expect(compareMayoralties([general, historicalRunoff], later).issues).toEqual(['HISTORICAL_UAT_BOUNDARIES'])
    expect(compareMayoralties(earlier, edition).issues).toEqual(['HISTORICAL_UAT_BOUNDARIES'])
  })

  it.each([
    ['2020-09-27', '2024-06-09', 'PSD-PRO ROMÂNIA', 1, 'kept', 'psd-pro-romania'],
    ['2020-09-27', '2024-06-09', '"ALIANȚA PNL-USR OLTENIȚA"', 1, 'changed', 'alianta-pnl-usr-oltenita'],
    ['2016-06-05', '2020-09-27', 'ALIANŢA ELECTORALĂ PSD + UNPR', 2, 'changed', 'alianta-electorala-psd-unpr'],
    ['2020-09-27', '2024-06-09', 'ALIANȚA ELECTORALĂ COALIȚIA PENTRU MARAMUREȘ CMM', 1, 'kept', 'alianta-electorala-coalitia-pentru-maramures-cmm'],
    ['2020-09-27', '2024-06-09', 'ALIANȚA PENTRU EXEMPLU', 1, 'incomparable', 'alianta-pentru-exemplu'],
  ] as const)('compares the printed list %s → %s: %s', (before, after, label, laterIndex, status, flowKey) => {
    const first = day(before, [0], { competitors: [{ kind: 'list', actorKey: null, label }] })
    const result = compareMayoralties([first], [day(after, [laterIndex])])
    expect(result.places[0]).toMatchObject({ status, before: { key: `list:${flowKey}` } })
  })

  it('recognises AUR by its full name on a keyless 2020 list', () => {
    const first = day('2020-09-27', [0], { competitors: [{ kind: 'list', actorKey: null, label: 'ALIANȚA PENTRU UNIREA ROMÂNILOR' }] })
    const result = compareMayoralties([first], [day('2024-06-09', [1])])
    expect(result.places[0]).toMatchObject({ before: { key: 'aur', families: ['aur'] } })
  })

  it('recognises the AUR party when the mayor table supplies its actor key', () => {
    const party = { kind: 'party' as const, actorKey: 'alianta-pentru-unirea-romanilor', label: 'ALIANȚA PENTRU UNIREA ROMÂNILOR' }
    const result = compareMayoralties(earlier, [day('2024-06-09', [0], { siruta: [siruta[0]], competitors: [party] })])
    expect(result.places[0]).toMatchObject({ status: 'changed', after: { key: 'aur', families: ['aur'] } })
  })

  it('requests three occurrences per edition, including the January 2021 repeat under 2020', () => {
    expect(mayoraltyEditions('2020-2024')).toEqual([keys, ['ro:local:2024:2024-06-09', 'ro:local:2024:2024-06-23', 'ro:local:2024:2024-07-07']])
    expect(mayoraltyEditions('2012-2020')).toEqual([])
  })

  it('uses the October leaders for the three ties and the September leader for an ordinary locality', () => {
    const { places } = compareMayoralties(earlier, edition)
    expect(places.slice(0, 3).map((place) => place.after?.key)).toEqual(['pnl', 'pnl', 'pnl'])
    expect(places[4].after?.key).toBe('psd')
  })

  it('keeps Moldova Nouă missing and annulled, and withholds provisional or tied September results', () => {
    const { places } = compareMayoralties(earlier, edition)
    expect(places[3]).toMatchObject({ siruta: '51056', status: 'missing', annulled: true, after: null })
    expect(places.slice(5)).toMatchObject([{ status: 'missing', after: null }, { status: 'missing', after: null }])
  })

  it('notes the withheld ranking of Moldova Nouă’s repeat, but not a provisional or tied September result', () => {
    const { places } = compareMayoralties(earlier, edition)
    expect(places[3].note).toBe('ranking-withheld')
    expect(places.map((place) => place.note)).toEqual([null, null, null, 'ranking-withheld', null, null, null])
    expect(compareMayoralties(edition, later).places[3]).toMatchObject({ status: 'missing', note: 'ranking-withheld' })
  })

  it('accepts a final leader only on the effective ballot date, including the cross-year repeat', () => {
    const initialOnly = { ...september, tied: siruta.map(() => false), qualityExceptions: [] }
    expect(compareMayoralties(earlier, [initialOnly]).places.slice(0, 4).map((p) => p.after)).toEqual([null, null, null, null])
    const repeatWithLeader = { ...january, leader: siruta.map(() => 2), tied: siruta.map(() => false), qualityDefaults: roster.qualityDefaults, qualityExceptions: [] }
    expect(compareMayoralties(earlier, [repeatWithLeader]).places.map((p) => p.after?.key ?? null)).toEqual([null, null, null, 'pnl', null, null, null])
  })

  it.each([
    ['2016 → 2020', earlier, edition, 1, 3],
    ['2020 → 2024', edition, later, 3, 1],
  ] as const)('counts kept and changed political families for %s', (_pair, before, after, kept, changed) => {
    const result = compareMayoralties(before, after)
    expect(result.totals).toEqual({ kept, changed, missing: 3, incomparable: 0 })
    expect(mayorFlows(result.places)).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'kept', count: kept }), expect.objectContaining({ status: 'changed', count: changed }),
    ]))
  })
})

describe('mayoralty comparisons', () => {
  it.each([
    ['2012', 'USL', '2016', 'PSD', 'kept'],
    ['2012', 'UNIUNEA SOCIAL LIBERALĂ', '2016', 'PNL', 'kept'],
    ['2012', 'UNIUNEA SOCIAL-LIBERALĂ CLUJ PSD+PNL', '2016', 'PSD', 'kept'],
    ['2004', 'ALIANȚA DA PNL PD', '2012', 'PDL', 'kept'],
    ['2004', 'PD', '2012', 'PARTIDUL DEMOCRAT LIBERAL', 'kept'],
    ['2004', 'PD', '2012', 'PD-L', 'kept'],
    ['2004', 'PD', '2012', 'PNL', 'changed'],
    ['2012', 'PDL', '2016', 'PNL', 'kept'],
    ['2004', 'PUR', '2012', 'PC', 'kept'],
    ['2004', 'PUR', '2012', 'USL', 'kept'],
    ['2012', 'PC', '2016', 'ALDE', 'kept'],
    ['2012', 'PC', '2016', 'PNL', 'changed'],
    ['2004', 'PNL', '2012', 'PDL', 'changed'],
    ['2004', 'PDSR', '2012', 'PSD', 'kept'],
    ['2004', 'FSN', '2012', 'PDL', 'kept'],
    ['2008', 'PARTIDUL LIBERAL DEMOCRAT', '2012', 'PDL', 'kept'],
    ['2012', 'PSD', '2016', 'PNL', 'changed'],
    ['2012', 'UDMR', '2016', 'UNIUNEA DEMOCRATĂ MAGHIARĂ DIN ROMÂNIA', 'kept'],
    ['2012', 'UNPR', '2016', 'UNIUNEA NAȚIONALĂ PENTRU PROGRESUL ROMÂNIEI', 'kept'],
    ['2012', 'UNPR', '2016', 'PNL', 'changed'],
    ['2016', 'ALIANȚA ELECTORALĂ PSD+ALDE DOLJ', '2024', 'PSD', 'kept'],
    ['2016', 'ALIANȚA ELECTORALĂ PSD+ALDE DOLJ', '2024', 'ALDE', 'kept'],
    ['2016', 'UDMR', '2024', 'ALIANȚA TIMIȘOARA UNITĂ USR - PMP - FORȚA DREPTEI - UDMR', 'kept'],
    ['2016', 'FORȚA DREPTEI', '2024', 'ALIANȚA DREAPTA UNITĂ USR - FORȚA DREPTEI', 'kept'],
    ['2016', 'Partidul Libertate, Unitate și Solidaritate', '2024', 'ALIANȚA PNL USR PLUS', 'kept'],
    ['2016', 'ALIANȚA LOCALĂ EXEMPLU', '2024', 'PSD', 'incomparable'],
    ['2016', 'PSD', '2024', 'ALIANȚA LOCALĂ EXEMPLU', 'incomparable'],
    ['2012', 'PSDUNPRPC', '2016', 'PSD', 'incomparable'],
    ['2012', 'ALIANȚA ELECTORALĂ PSD-UNPR-PC', '2016', 'PC', 'kept'],
    ['2016', 'XYZ', '2024', 'XYZ', 'incomparable'],
    // Researched members of opaque alliances (owner, 8 December 2026; sources in the Hartă notes).
    ['2020', 'ALIANȚA ELECTORALĂ COALIȚIA PENTRU MARAMUREȘ CMM', '2024', 'PSD', 'kept'],
    ['2016', 'PARTIDUL PUTERII UMANISTE (SOCIAL LIBERAL)', '2020', 'ALIANȚA ELECTORALĂ COALIȚIA PENTRU MARAMUREȘ CMM', 'kept'],
    ['2020', 'ALIANȚA ELECTORALĂ COALIȚIA PENTRU MARAMUREȘ CMM', '2024', 'UDMR', 'changed'],
    ['2016', 'ALIANȚA ELECTORALĂ PSD+ALDE', '2020', 'PRO CARAȘ-SEVERIN', 'kept'],
    ['2020', 'PRO CARAȘ-SEVERIN', '2024', 'PNL', 'changed'],
    ['2020', 'ALIANȚA SOCIAL LIBERALĂ', '2024', 'ALDE', 'kept'],
    ['2020', 'ALIANȚA SOCIAL LIBERALĂ', '2024', 'PNL', 'changed'],
    ['2016', 'ALIANŢA ELECTORALĂ MPP - EMNP', '2020', 'PARTIDUL POPULAR MAGHIAR DIN TRANSILVANIA', 'kept'],
    ['2016', 'PARTIDUL CIVIC MAGHIAR - MAGYAR POLGÁRI PÁRT', '2020', 'PARTIDUL CIVIC MAGHIAR', 'kept'],
    ['2016', 'PARTIDUL CIVIC MAGHIAR - MAGYAR POLGÁRI PÁRT', '2020', 'ALIANȚA MAGHIARĂ DIN TRANSILVANIA', 'kept'],
    ['2020', 'ALIANȚA MAGHIARĂ DIN TRANSILVANIA - ERDÉLYI MAGYAR SZÖVETSÉG (AMT-EMSZ)', '2024', 'ALIANȚA MAGHIARĂ DIN TRANSILVANIA - ERDÉLYI MAGYAR SZÖVETSÉG', 'kept'],
    ['2020', 'ALIANȚA MAGHIARĂ DIN TRANSILVANIA', '2024', 'UDMR', 'changed'],
    ['2016', 'PARTIDUL PUTERII UMANISTE (SOCIAL LIBERAL)', '2024', 'PARTIDUL UMANIST SOCIAL LIBERAL', 'kept'],
    ['2016', 'COMUNITATEA RUȘILOR LIPOVENI DIN ROMÂNIA', '2020', 'COMUNITATEA RUȘILOR LIPOVENI DIN ROMÂNIA', 'kept'],
    ['2020', 'COMUNITATEA RUȘILOR LIPOVENI DIN ROMÂNIA', '2024', 'PSD', 'changed'],
    // Single organisations, and a list whose backers the sources dispute, stay incomparable (owner, 8 December 2026).
    ['2016', 'PNȚCD', '2020', 'Alianța Național Țărănistă', 'incomparable'],
    ['2020', 'ALIANȚA MAGHIARĂ DIN TRANSILVANIA', '2024', 'Forța Civică Maghiară - Magyar Polgári Erő', 'incomparable'],
    ['2016', 'Asociația Partida Romilor “PRO-Europa”', '2020', 'PSD', 'incomparable'],
    ['2020', 'PNȚCD', '2024', 'Blocul Suveranist Român', 'incomparable'],
    ['2016', 'Coaliția pentru Baia Mare', '2020', 'PSD', 'incomparable'],
  ])('classifies %s %s → %s %s as %s', (year, from, nextYear, to, status) => {
    // 2020's single-round mayors come from the general ballot of 27 September.
    const ballot = (year: string, label: string) => day(year === '2020' ? '2020-09-27' : `${year}-06-09`, [0], { competitors: [{ kind: 'list', actorKey: null, label }] })
    const result = compareMayoralties([ballot(year, from)], [ballot(nextYear, to)])
    expect(result.places[0]?.status).toBe(status)
    expect(mayorFlows(result.places)).toMatchObject([{ status, count: 1 }])
  })

  // One-place local alliances (owner, 8 December 2026): each research row names one locality, so the members apply only there.
  // Rebra's 2020 tie was decided at the ballot of 11 October.
  const date2020 = (siruta: string) => (siruta === '34262' ? '2020-10-11' : '2020-09-27')
  const atPlace = (siruta: string, year: string, label: string) =>
    day(year === '2020' ? date2020(siruta) : `${year}-06-09`, [0], { siruta: [siruta], competitors: [{ kind: 'list', actorKey: null, label }] })
  it.each([
    ['34262', '2016', 'PSD', '2020', 'Alianța pentru Rebra', 'kept'],
    ['34262', '2020', 'Alianța pentru Rebra', '2024', 'PNL', 'changed'],
    ['35054', '2020', 'Alianța pentru Telciu', '2024', 'PRO ROMÂNIA', 'kept'],
    ['120968', '2016', 'PARTIDUL PUTERII UMANISTE (SOCIAL LIBERAL)', '2020', 'Alianța Electorală "Alianța pentru Bicaz 2020"', 'kept'],
    ['130981', '2020', 'Alianța pentru Băicoi', '2024', 'PARTIDUL UMANIST SOCIAL LIBERAL', 'kept'],
    ['135315', '2020', 'Alianța PRO Starchiojd', '2024', 'PRO ROMÂNIA', 'kept'],
    ['125418', '2020', '"Alianța Electorală PSD+P.r. Balș"', '2024', 'PSD', 'kept'],
    ['61372', '2020', 'PSD-PNȚCD', '2024', 'PSD', 'kept'],
    ['61372', '2016', 'PMP', '2020', 'PSD-PNȚCD', 'changed'],
    ['20297', '2020', 'Alința Partidul Național Liberal-Uniunea Salvați România-Partidul Libertate Unitate și Solidaritate (PNL-USR-Plus)', '2024', 'PNL', 'kept'],
    ['179178', '2020', 'Alianța Electorală PSD-Ppu (Social-Liberal)', '2024', 'PSD', 'kept'],
    ['179169', '2020', 'Alianța PRO București 2020', '2024', 'PSD', 'changed'],
    ['156277', '2020', 'Alianța pentru Cenei', '2024', 'PSD', 'kept'],
    // Șag: PSD, ALDE and Partidul Republican in 2020; PSD and PUSL in 2024.
    ['158779', '2016', 'ALDE', '2020', 'Alianța pentru Șag', 'kept'],
    ['158779', '2016', 'ALDE', '2024', 'Alianța pentru Șag', 'changed'],
    ['158779', '2016', 'PARTIDUL PUTERII UMANISTE (SOCIAL LIBERAL)', '2024', 'Alianța pentru Șag', 'kept'],
    // The same ballot name at another locality gets none of the researched members.
    ['33000', '2016', 'PSD', '2020', 'Alianța pentru Rebra', 'incomparable'],
    ['61373', '2020', 'PSD-PNȚCD', '2024', 'PSD', 'incomparable'],
  ] as const)('classifies the one-place list at %s: %s %s → %s %s as %s', (siruta, year, from, nextYear, to, status) => {
    const result = compareMayoralties([atPlace(siruta, year, from)], [atPlace(siruta, nextYear, to)])
    expect(result.places[0]?.status).toBe(status)
    expect(mayorFlows(result.places)).toMatchObject([{ status, count: 1 }])
  })

  it.each([
    ['61372', 'PSD-PNȚCD', ['psd', 'party:partidul-national-taranesc-crestin-democrat']],
    ['125418', '"Alianța Electorală PSD+P.r. Balș"', ['psd', 'pro']],
    ['20297', 'Alința Partidul Național Liberal-Uniunea Salvați România-Partidul Libertate Unitate și Solidaritate (PNL-USR-Plus)', ['pnl', 'usr', 'party:partidul-libertate-unitate-si-solidaritate', 'pd', 'pld']],
    ['156277', 'Alianța pentru Cenei', ['psd']],
    ['179169', 'Alianța PRO București 2020', ['pro']],
  ] as const)('gives the one-place list at %s (%s) exactly its documented families, under its own list key', (siruta, label, families) => {
    const { places } = compareMayoralties([atPlace(siruta, '2020', label)], [atPlace(siruta, '2024', 'PSD')])
    expect(places[0]?.before?.key).toMatch(/^list:/u)
    expect([...(places[0]?.before?.families ?? [])].sort()).toEqual([...families].sort())
  })

  it.each([
    ['ANA EXEMPLU', 'ANA EXEMPLU', 'same-independent'],
    ['ANA EXEMPLU', 'Ana  Exemplú', 'same-independent'],
    ['ANA EXEMPLU', 'ANA-MARIA EXEMPLU', null],
    ['ANA EXEMPLU', 'ION EXEMPLU', null],
  ] as const)('keeps independent %s → %s incomparable, noting the same name: %s', (from, to, note) => {
    const independent = (date: string, label: string) => day(date, [0], { competitors: [{ kind: 'independent', actorKey: null, label }] })
    const result = compareMayoralties([independent('2016-06-05', from)], [independent('2020-09-27', to)])
    expect(result.places[0]).toMatchObject({ status: 'incomparable', note })
    expect(result.totals).toEqual({ kept: 0, changed: 0, incomparable: 1, missing: 0 })
  })

  it('keeps one identity for the Russian-Lipovan community across a keyless list and its 2024 actor key', () => {
    const list = day('2020-09-27', [0], { competitors: [{ kind: 'list', actorKey: null, label: 'COMUNITATEA RUȘILOR LIPOVENI DIN ROMÂNIA' }] })
    const org = day('2024-06-09', [0], { competitors: [{ kind: 'minority_org', actorKey: 'comunitatea-rusilor-lipoveni-din-romania', label: 'COMUNITATEA RUȘILOR LIPOVENI DIN ROMÂNIA' }] })
    const { places } = compareMayoralties([list], [org])
    expect(places[0]).toMatchObject({ status: 'kept', before: { key: 'party:comunitatea-rusilor-lipoveni-din-romania' } })
    expect(places[0].after?.key).toBe(places[0].before?.key)
  })

  it.each([
    ['an aggregate of independents', 'independents_bucket', 'INDEPENDENȚI'],
    ['an unnamed independent', 'independent', ''],
  ] as const)('never notes %s as the same person', (_label, kind, label) => {
    const winner = (date: string) => day(date, [0], { competitors: [{ kind, actorKey: null, label }] })
    expect(compareMayoralties([winner('2016-06-05')], [winner('2020-09-27')]).places[0]).toMatchObject({ status: 'incomparable', note: null })
  })

  it.each([
    ['2024', 'ALIANȚA SOCIAL LIBERALĂ', '2024', 'PSD'],
    ['2016', 'ALIANȚA ELECTORALĂ COALIȚIA PENTRU MARAMUREȘ CMM', '2024', 'PSD'],
    ['2016', 'PRO CARAȘ-SEVERIN', '2024', 'PSD'],
    ['2024', 'ALIANȚA ELECTORALĂ MPP - EMNP', '2024', 'PARTIDUL POPULAR MAGHIAR DIN TRANSILVANIA'],
    ['2016', 'Alianța pentru Rebra', '2024', 'PSD'],
    ['2024', 'Alianța pentru Băicoi', '2024', 'PSD'],
    ['2016', 'Alianța pentru Șag', '2024', 'PSD'],
  ] as const)('applies researched members only to the edition their source covers: %s %s', (year, label, nextYear, to) => {
    const ballot = (date: string, name: string) => day(date, [0], { competitors: [{ kind: 'list', actorKey: null, label: name }] })
    const result = compareMayoralties([ballot(`${year}-06-09`, label)], [ballot(`${nextYear}-06-09`, to)])
    expect(result.places[0]?.before?.families).toEqual([])
  })

  it('adds no note to a kept, changed or ordinary incomparable mayoralty', () => {
    const ballot = (date: string, index: number) => day(date, [index])
    expect(compareMayoralties([ballot('2016-06-05', 0)], [ballot('2024-06-09', 1)]).places[0]).toMatchObject({ status: 'kept', note: null })
    expect(compareMayoralties([ballot('2016-06-05', 0)], [ballot('2024-06-09', 2)]).places[0]).toMatchObject({ status: 'changed', note: null })
    expect(compareMayoralties([ballot('2016-06-05', 3)], [ballot('2024-06-09', 4)]).places[0]).toMatchObject({ status: 'incomparable', note: null })
  })

  it('uses one flow identity for the UIPS acronym, ballot names and actor keys', () => {
    const fullName = 'Uniunea Independentă pentru Sighișoara'
    const standalone: MayorTable['competitors'] = [
      { kind: 'list', actorKey: null, label: 'UIPS' },
      { kind: 'list', actorKey: null, label: fullName },
      { kind: 'list', actorKey: null, label: `Partidul ${fullName}` },
      { kind: 'party', actorKey: 'uniunea-independenta-pentru-sighisoara', label: 'UIPS' },
      { kind: 'party', actorKey: 'uips', label: fullName },
    ]
    const before = day('2016-06-05', [0, 1, 2, 3, 4], { competitors: standalone })
    const after = day('2024-06-09', [0, 0, 0, 0, 0], { competitors: [{ kind: 'list', actorKey: null, label: 'ALIANȚA ELECTORALĂ UIPS - FORȚA DREPTEI' }] })
    const result = compareMayoralties([before], [after])
    expect(mayorFlows(result.places)).toEqual([
      { from: 'party:uniunea-independenta-pentru-sighisoara', to: 'list:alianta-electorala-uips-forta-dreptei', status: 'kept', count: 5 },
    ])
  })

  it.each([
    ['2014-07-25', 'changed'],
    ['2014-07-26', 'kept'],
  ])('applies the PDL merger to PNL and its alliances by ballot day (%s)', (date, status) => {
    const prior = ['PD', 'PLD'].map((label) => ({ kind: 'list' as const, actorKey: null, label }))
    const later = ['PNL', 'ALIANȚA ELECTORALĂ PSD PNL'].map((label) => ({ kind: 'list' as const, actorKey: null, label }))
    const before = day('2012-06-10', [0, 1], { competitors: prior })
    const after = day(date, [0, 1], { competitors: later })
    expect(compareMayoralties([before], [after]).places.map((place) => place.status)).toEqual([status, status])
  })

  it('counts line-to-line flows once and keeps their classification when both ends fold into Alte', () => {
    const roster = [...competitors, { kind: 'list' as const, actorKey: null, label: 'USL' }]
    const before = day('2012-06-10', [8, 8, 8, 0, 3, 4, null], { competitors: roster })
    const after = day('2016-06-05', [1, 1, 2, 2, 3, 2, 2])
    const result = compareMayoralties([before], [after])
    expect(mayorFlows(result.places)).toEqual(expect.arrayContaining([
      { from: 'usl', to: 'psd', status: 'kept', count: 2 },
      { from: 'usl', to: 'pnl', status: 'kept', count: 1 },
      { from: 'psd', to: 'pnl', status: 'changed', count: 1 },
      { from: 'ind', to: 'ind', status: 'incomparable', count: 1 },
    ]))
    const folded = mayorFlows(result.places, 0)
    expect(folded).toHaveLength(3)
    expect(folded).toEqual(expect.arrayContaining([
      { from: 'other', to: 'other', status: 'kept', count: 3 },
      { from: 'other', to: 'other', status: 'changed', count: 1 },
      { from: 'other', to: 'other', status: 'incomparable', count: 2 },
    ]))
  })

  it('uses the latest declared award, ignores empty later roster rows and annulled awards, and never substitutes vote rank', () => {
    const initial = day('2004-06-06', [0, 0, null, null])
    const later = day('2004-06-27', [2, null, 2, null], { leader: [0, 0, 0, 0], qualityExceptions: [{ placeIndex: 2, quality: quality('awarded', annulled) }] })
    const result = compareMayoralties([later, initial], [day('2012-06-10', [1, 1, 1, 1])])
    expect(result.places.map((p) => p.status)).toEqual(['changed', 'kept', 'missing', 'missing'])
    expect(result.places[2]?.annulled).toBe(true)
  })

  it('uses only an untied final leader on the applicable 2024 date, including the two runoffs and the repeat', () => {
    const siruta = ['1', '2', '3', '4', '6468', '116046', '63286', '8', '9']
    const before = day('2016-06-05', siruta.map(() => 0), { siruta })
    const general = day('2024-06-09', siruta.map(() => 1), {
      siruta, leader: [1, 1, null, 1, 1, 1, 1, 1, 1], tied: [false, true, null, false, false, false, false, false, null],
      qualityExceptions: [{ placeIndex: 3, quality: quality('leader', annulled) }, { placeIndex: 7, quality: { ...quality('leader'), finality: 'provisional' } }],
    })
    const runoff = day('2024-06-23', [2, 2], { siruta: ['6468', '116046'], tied: [false, true] })
    const repeat = day('2024-07-07', [2], { siruta: ['63286'] })
    const result = compareMayoralties([before], [repeat, general, runoff])
    expect(result.places.map((p) => p.status)).toEqual(['kept', 'missing', 'missing', 'missing', 'changed', 'missing', 'changed', 'missing', 'missing'])
  })

  it('applies the quality exception instead of its default', () => {
    const after = day('2024-06-09', [1, 1], { qualityDefaults: [quality('leader', annulled)], qualityExceptions: [{ placeIndex: 0, quality: quality('leader') }] })
    expect(compareMayoralties([day('2016-06-05', [1, 1])], [after]).places.map((p) => p.status)).toEqual(['kept', 'missing'])
  })

  it('compares identities before folding small lines, counts once per SIRUTA, and retains each geography and missing historical place', () => {
    const countyCode = ['CJ', 'CJ', 'CJ', 'AB', 'AB', 'AB', 'AB', 'AB']
    const unmatched = { count: 2, placeKeys: ['uat:90', 'uat:91'] }
    const before = day('2012-06-10', [0, 3, 5, 3, 4, 5, null, 7], { countyCode, unmatched })
    const later = day('2012-06-24', [], { unmatched })
    const after = day('2016-06-05', [1, 3, 6, 2, 4, 2, 1, 7], { countyCode, unmatched: { count: 1, placeKeys: ['uat:91'] } })
    const result = compareMayoralties([before, later], [after])
    expect(result.totals).toEqual({ kept: 3, changed: 2, incomparable: 2, missing: 3 })
    expect(result.counties.get('CJ')).toEqual({ kept: 2, changed: 0, incomparable: 1, missing: 0 })
    expect(result.counties.get('AB')).toEqual({ kept: 1, changed: 2, incomparable: 1, missing: 1 })
    expect(result.unmatched).toBe(2)
    expect(keptShare(result.counties.get('AB'))).toBe(1 / 3)
    expect(keptShare({ kept: 0, changed: 1, missing: 2, incomparable: 2 })).toBe(0)
    expect(keptShare({ kept: 0, changed: 0, missing: 2, incomparable: 2 })).toBeNull()
    expect(result.places[1]?.before?.label).toBe('Ana Exemplu')
    const flows = mayorFlows(result.places, 1)
    expect(flows.reduce((n, flow) => n + flow.count, 0)).toBe(7)
    expect(mayorFlows(result.places)).toContainEqual({ from: 'ind', to: 'pnl', status: 'changed', count: 1 })
    expect(flows.some((flow) => flow.from === 'other' || flow.to === 'other')).toBe(true)
  })

  it('keeps normalized single-party labels and distinct minor actors, but cannot compare an unlinked joint list', () => {
    const labels: MayorTable['competitors'] = [
      { kind: 'list', actorKey: null, label: 'PSD PNL EXEMPLU' },
      { kind: 'party', actorKey: null, label: 'PARTIDUL SOCIAL DEMOCRAT' },
      { kind: 'party', actorKey: 'mic-a', label: 'Grup A' },
      { kind: 'party', actorKey: 'mic-b', label: 'Grup B' },
      competitors[1],
    ]
    const before = day('2012-06-10', [0, 1, 2], { competitors: labels })
    const after = day('2016-06-05', [0, 4, 3], { competitors: labels })
    expect(compareMayoralties([before], [after]).places.map((p) => p.status)).toEqual(['incomparable', 'kept', 'changed'])
  })

  it('counts the six Bucharest sector mayoralties without the general mayor’s city roster row', () => {
    const sectors = ['179141', '179150', '179169', '179178', '179187', '179196']
    const siruta = ['179132', ...sectors]
    const roster = { siruta, countyCode: siruta.map(() => 'B') }
    const awards = [null, 1, 1, 1, 1, 1, 1]
    const result = compareMayoralties([day('2012-06-10', awards, roster)], [day('2016-06-05', awards, roster)])
    expect(result.places.map((place) => place.siruta)).toEqual(sectors)
    expect(result.totals).toEqual({ kept: 6, changed: 0, incomparable: 0, missing: 0 })
    expect(result.counties.get('B')).toEqual(result.totals)
  })

  it.each(['-', '–', '—', '+', '/', ' '])('recognises unreviewed and reviewed joint lists with separator "%s"', (separator) => {
    const list = (label: string, actorKey: string | null = null) => ({ kind: 'list' as const, label, actorKey })
    const labels = [
      list(`PSD${separator}UNPR`), list('PSD/UNPR'), competitors[1], list(`ARI${separator}REPER`, 'local-list'),
      list(`ALIANȚA ELECTORALĂ PSD${separator}PNL`), list('ALIANȚA ELECTORALĂ PSD PNL'),
      list(`XYZ${separator}QRS`), list(`Partidul Exemplu${separator}Partidul Nou`),
    ]
    const before = day('2012-06-10', [0, 0, 3, 4, 6, 7], { competitors: labels })
    const after = day('2016-06-05', [1, 2, 2, 5, 2, 2], { competitors: labels })
    const result = compareMayoralties([before], [after])
    expect(result.places.map((place) => place.status)).toEqual(['incomparable', 'incomparable', 'incomparable', 'kept', 'incomparable', 'incomparable'])
    expect(mayorFlows(result.places).filter((row) => row.status === 'kept')).toEqual([{ from: 'psdpnl', to: 'psdpnl', status: 'kept', count: 1 }])
  })

  it.each(['-', '–', '—', '+', '/', ' '])('does not give an ambiguous list of unreviewed names an identity based on "%s"', (separator) => {
    const labels: MayorTable['competitors'] = [
      { kind: 'list', actorKey: null, label: `Gruparea Exemplu${separator}Formațiunea Exemplu` },
      { kind: 'list', actorKey: null, label: `Partidul Exemplu${separator}UNPR` },
    ]
    const before = day('2012-06-10', [0, 1], { competitors: labels })
    expect(compareMayoralties([before], [day('2016-06-05', [1, 1])]).places.map((place) => place.status)).toEqual(['incomparable', 'incomparable'])
  })

  it('retains a minor party’s identity and a single-organisation list with a compound ballot name', () => {
    const labels: MayorTable['competitors'] = [
      { kind: 'party', actorKey: 'formatiunea-exemplu', label: 'Formațiunea Exemplu' },
      { kind: 'list', actorKey: null, label: 'Asociația Exemplu Pro-Europa' },
    ]
    const before = day('2012-06-10', [0, 1], { competitors: labels })
    const after = day('2016-06-05', [0, 1], { competitors: labels })
    expect(compareMayoralties([before], [after]).totals.kept).toBe(2)
  })

  it.each(['-', '–', '—', '+', '/', ' '])('keeps opaque members incomparable with separator "%s"', (separator) => {
    const labels: MayorTable['competitors'] = [{ kind: 'list', actorKey: null, label: `Stejarul${separator}Viitorul` }]
    const before = day('2012-06-10', [0], { competitors: labels })
    expect(compareMayoralties([before], [day('2016-06-05', [1])]).totals.incomparable).toBe(1)
  })

  it('attributes only scoped historical keys to a county, even when both editions report the same unmatched UAT', () => {
    const historical = { count: 1, placeKeys: ['uat:90'] }
    const county = { requestedCountyCode: 'CJ', unmatched: historical }
    const result = compareMayoralties([day('2012-06-10', [], county)], [day('2016-06-05', [], county)])
    expect(result.counties.get('CJ')).toEqual({ kept: 0, changed: 0, incomparable: 0, missing: 1 })
    expect(result.places[0]).toMatchObject({ siruta: '90', county: 'CJ', status: 'missing', unmatched: true })
  })

  it('rejects misaligned columns, ambiguous roster keys, invalid references and incomplete unmatched counts', () => {
    const data = day('2016-06-05', [0, 1])
    for (const invalid of [{ leader: [null] }, { awarded: [77, null] }, { siruta: ['1', '1'] }, { unmatched: { count: 2, placeKeys: ['uat:90'] } }]) {
      expect(mayorTableSchema.safeParse({ ...data, ...invalid }).success).toBe(false)
    }
    const counts = ['0', null]
    const full = electionUatTableSchema.parse({
      ...data, registered: counts, voted: counts, valid: counts, participationPercent: ['0.0', null], runnerUp: [null, null], leaderVotes: counts,
      runnerUpVotes: counts, marginVotes: counts, marginPoints: [null, null], competitorCount: [1, null], reportedVotes: counts,
      actorVotes: [{ actorKey: 'ex', votes: counts, share: ['0.0', null] }], optionVotes: [],
    })
    expect(full.registered).toEqual(['0', null])
    expect(full.actorVotes[0]?.votes).toEqual(['0', null])
    for (const invalid of [
      { reportedVotes: ['0'] }, { actorVotes: [{ actorKey: 'ex', votes: counts, share: ['0.0'] }] },
      { optionVotes: [{ label: 'Da', votes: ['0'], share: counts }] }, { optionVotes: [{ label: 'Nu', votes: counts, share: [] }] },
    ]) expect(electionUatTableSchema.safeParse({ ...full, ...invalid }).success).toBe(false)
    expect(full.awarded[0]).toBe(0)
  })
})

it.each([
  ['ALIANŢA ELECTORALĂ PSD-PNL VÂLCEA', 'PSD', 'kept'],
  ['ALIANŢA ELECTORALĂ PSD+PNL MEHEDINŢI', 'PNL', 'kept'],
  ['ALIANŢA ELECTORALĂ PARTIDUL SOCIAL DEMOCRAT-PARTIDUL NAŢIONAL LIBERAL', 'PSD', 'kept'],
  ['ALIANŢA DE CENTRU - DREAPTA PARTIDUL NAŢIONAL LIBERAL - PARTIDUL CONSERVATOR', 'PNL', 'kept'],
  ['ALIANŢA ELECTORALĂ PSD-PNL VÂLCEA', 'ALDE', 'changed'],
  ['ALIANŢA NECUNOSCUTĂ PSD PNL', 'PSD', 'incomparable'],
])('compares the printed 2012 alliance %s with %s', (label, later, status) => {
  const ballot = (date: string, name: string) => day(date, [0], { competitors: [{ kind: 'list', actorKey: null, label: name }] })
  const alliance = ballot('2012-06-10', label)
  expect(compareMayoralties([alliance], [ballot('2016-06-05', later)]).places[0].status).toBe(status)
  expect(compareMayoralties([ballot('2004-06-06', later)], [alliance]).places[0].status).toBe(status)
})

// The 2012 county alliances whose names hide their members (owner, 12 December 2026: core members only). The Central
// Electoral Bureau's 2012 sign list captions each as an electoral alliance; the members come from dated press.
describe('the 2012 county alliances', () => {
  const PDL = ['pd', 'pld']
  const UNPR = 'party:uniunea-nationala-pentru-progresul-romaniei'
  const PNTCD = 'party:partidul-national-taranesc-crestin-democrat'
  const PER = 'party:partidul-ecologist-roman'
  const FDGR = 'party:forumul-democrat-al-germanilor-din-romania'
  const ALLIANCES: readonly (readonly [string, readonly string[]])[] = [
    ['MIŞCAREA CREŞTIN-LIBERALĂ', [...PDL, PER]],
    ['ALIANŢA ELECTORALĂ POPULARĂ PROGRESISTĂ EUROPEANĂ LIBERALĂ', [...PDL, UNPR, PNTCD]],
    ['MIŞCAREA PENTRU NOUL MEHEDINŢI', [...PDL, UNPR, PNTCD, PER]],
    ['MIŞCAREA PENTRU BOTOŞANI', PDL],
    ['ALIANŢA PENTRU ARGEŞ ŞI MUSCEL', [...PDL, PNTCD]],
    ['ALIANŢA PENTRU TELEORMAN', [...PDL, PNTCD]],
    // Bacău: UNPR ran its own lists in some communes, so only PDL holds for every place.
    ['ALIANŢA PENTRU BACĂU', PDL],
    ['UNIUNEA SOCIAL POPULARĂ', [...PDL, UNPR, PNTCD]],
    ['ALIANŢA PENTRU IALOMIŢA', [...PDL, UNPR]],
    ['ALIANŢA POPULAR-CREŞTINĂ', [...PDL, UNPR, PNTCD]],
    ['ALIANŢA PENTRU VIITORUL BRĂILEI', [...PDL, UNPR, PNTCD]],
    ['ALIANŢA PENTRU MUREŞ', [...PDL, UNPR, PER]],
    ['ALIANŢA PENTRU PROGRES', [...PDL, UNPR]],
    ['ALIANŢA PENTRU VRANCEA', [...PDL, UNPR]],
    ['MIŞCAREA PENTRU NOUL GIURGIU', [...PDL, PER]],
    ['UNIUNEA PENTRU TIMIŞ', [PNTCD, FDGR]],
  ]
  const RESEARCHED = new Set([...PDL, UNPR, PNTCD, PER, FDGR])
  const at = (siruta: string, date: string, label: string) => day(date, [0], { siruta: [siruta], competitors: [{ kind: 'list', actorKey: null, label }] })
  const place = (siruta: string, from: readonly [string, string], to: readonly [string, string]) =>
    compareMayoralties([at(siruta, ...from)], [at(siruta, ...to)]).places[0]

  it.each([...ALLIANCES, ['UNIUNEA PENTRU MARAMUREŞ PDL UNPR', [...PDL, UNPR]] as const])('gives %s exactly its core members, under its own list key', (label, families) => {
    const before = place('1', ['2012-06-10', label], ['2016-06-05', 'PARTIDUL SOCIAL DEMOCRAT'])?.before
    expect(before?.key).toMatch(/^list:/u)
    expect([...(before?.families ?? [])].sort()).toEqual([...families].sort())
  })

  // A 2016 PNL mayor continues a PDL alliance, because PDL merged into PNL in 2014.
  it.each([
    ['10006', 'Birchiș', 'MIŞCAREA CREŞTIN-LIBERALĂ', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['10195', 'Bocsig', 'MIŞCAREA CREŞTIN-LIBERALĂ', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['120726', 'Piatra-Neamț', 'ALIANŢA ELECTORALĂ POPULARĂ PROGRESISTĂ EUROPEANĂ LIBERALĂ', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['122187', 'Crăcăoani', 'ALIANŢA ELECTORALĂ POPULARĂ PROGRESISTĂ EUROPEANĂ LIBERALĂ', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['123790', 'Poiana Teiului', 'ALIANŢA ELECTORALĂ POPULARĂ PROGRESISTĂ EUROPEANĂ LIBERALĂ', 'ALIANŢA ELECTORALĂ PSD+UNPR', 'kept'],
    ['111097', 'Căzănești', 'MIŞCAREA PENTRU NOUL MEHEDINŢI', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['109924', 'Baia de Aramă', 'MIŞCAREA PENTRU NOUL MEHEDINŢI', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['36131', 'Albești', 'MIŞCAREA PENTRU BOTOŞANI', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['35884', 'Stăuceni', 'MIŞCAREA PENTRU BOTOŞANI', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['13668', 'Costești', 'ALIANŢA PENTRU ARGEŞ ŞI MUSCEL', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['13276', 'Bradu', 'ALIANŢA PENTRU ARGEŞ ŞI MUSCEL', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['152500', 'Cervenia', 'ALIANŢA PENTRU TELEORMAN', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['151816', 'Nanov', 'ALIANŢA PENTRU TELEORMAN', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['21098', 'Ardeoani', 'ALIANŢA PENTRU BACĂU', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['20563', 'Onești', 'ALIANŢA PENTRU BACĂU', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['86990', 'Petroșani', 'UNIUNEA SOCIAL POPULARĂ', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['86810', 'Hunedoara', 'UNIUNEA SOCIAL POPULARĂ', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['100736', 'Manasia', 'ALIANŢA PENTRU IALOMIŢA', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['100709', 'Ciocârlia', 'ALIANŢA PENTRU IALOMIŢA', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['101724', 'Căscioarele', 'ALIANŢA POPULAR-CREŞTINĂ', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['103014', 'Fundeni', 'ALIANŢA POPULAR-CREŞTINĂ', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['42771', 'Surdila-Greci', 'ALIANŢA PENTRU VIITORUL BRĂILEI', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['42708', 'Chiscani', 'ALIANŢA PENTRU VIITORUL BRĂILEI', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['115307', 'Bahnea', 'ALIANŢA PENTRU MUREŞ', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['116545', 'Deda', 'ALIANŢA PENTRU MUREŞ', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['75819', 'Buciumeni', 'ALIANŢA PENTRU PROGRES', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['75472', 'Târgu Bujor', 'ALIANŢA PENTRU PROGRES', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['175590', 'Ciorăști', 'ALIANŢA PENTRU VRANCEA', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['174780', 'Câmpineanca', 'ALIANŢA PENTRU VRANCEA', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    // No Giurgiu or Maramureș place of these lists had a PNL mayor in 2016, so their PNL rows are synthetic.
    ['1', 'synthetic', 'MIŞCAREA PENTRU NOUL GIURGIU', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['101519', 'Bulbucata', 'MIŞCAREA PENTRU NOUL GIURGIU', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['1', 'synthetic', 'UNIUNEA PENTRU MARAMUREŞ PDL UNPR', 'PARTIDUL NAȚIONAL LIBERAL', 'kept'],
    ['107485', 'Botiza', 'UNIUNEA PENTRU MARAMUREŞ PDL UNPR', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    // Uniunea pentru Timiș is PNȚCD and FDGR, not a PDL alliance.
    ['155289', 'Ghiroda', 'UNIUNEA PENTRU TIMIŞ', 'PARTIDUL NAȚIONAL LIBERAL', 'changed'],
    ['157736', 'Mănăștiur', 'UNIUNEA PENTRU TIMIŞ', 'PARTIDUL SOCIAL DEMOCRAT', 'changed'],
    ['1', 'synthetic', 'UNIUNEA PENTRU TIMIŞ', 'FORUMUL DEMOCRAT AL GERMANILOR DIN ROMÂNIA', 'kept'],
  ] as const)('compares 2012 → 2016 at %s (%s): %s → %s is %s', (siruta, _name, label, later, status) => {
    expect(place(siruta, ['2012-06-10', label], ['2016-06-05', later])?.status).toBe(status)
  })

  it.each([
    ['10006', 'Birchiș', 'PARTIDUL  DEMOCRAT', 'MIŞCAREA CREŞTIN-LIBERALĂ', 'kept'],
    ['1', 'synthetic', 'PARTIDUL ECOLOGIST ROMAN', 'MIŞCAREA CREŞTIN-LIBERALĂ', 'kept'],
    ['17824', 'Oarja', 'PARTIDUL NATIONAL TARANESC CRESTIN DEMOCRAT', 'ALIANŢA PENTRU ARGEŞ ŞI MUSCEL', 'kept'],
    ['16427', 'Dobrești', 'PARTIDUL NATIONAL LIBERAL', 'ALIANŢA PENTRU ARGEŞ ŞI MUSCEL', 'changed'],
    ['157736', 'Mănăștiur', 'PARTIDUL NATIONAL TARANESC CRESTIN DEMOCRAT', 'UNIUNEA PENTRU TIMIŞ', 'kept'],
    // Core members only: PER and PNȚCD are weak members in Botoșani, so these stay changed.
    ['36952', 'Cristinești', 'PARTIDUL ECOLOGIST ROMAN', 'MIŞCAREA PENTRU BOTOŞANI', 'changed'],
    ['37173', 'Drăgușeni', 'PARTIDUL NATIONAL TARANESC CRESTIN DEMOCRAT', 'MIŞCAREA PENTRU BOTOŞANI', 'changed'],
  ] as const)('compares 2004 → 2012 at %s (%s): %s → %s is %s', (siruta, _name, earlier, label, status) => {
    expect(place(siruta, ['2004-06-06', earlier], ['2012-06-10', label])?.status).toBe(status)
  })

  it.each(ALLIANCES)('gives %s none of its 2012 members in another edition', (label) => {
    for (const [from, to] of [[['2016-06-05', label], ['2020-09-27', 'PARTIDUL NAȚIONAL LIBERAL']], [['2004-06-06', label], ['2012-06-10', 'PDL']]] as const) {
      const result = place('1', from, to)
      expect(result?.before?.families.filter((family) => RESEARCHED.has(family))).toEqual([])
      expect(result?.status).not.toBe('kept')
    }
  })

  it('keeps an unknown 2012 „Mișcarea pentru …" list incomparable, not a party of its own', () => {
    const result = place('1', ['2012-06-10', 'MIȘCAREA PENTRU EXEMPLU'], ['2020-09-27', 'PARTIDUL SOCIAL DEMOCRAT'])
    expect(result).toMatchObject({ status: 'incomparable', before: { key: 'list:miscarea-pentru-exemplu', families: [] } })
  })

  // The 2012 sign list is the only evidence that a „Mișcarea …" winner was an alliance (BR-A N2).
  it('reads a „Mișcarea …" winner outside 2012 as its own single party', () => {
    const party = { key: 'party:miscarea-pentru-exemplu', families: ['party:miscarea-pentru-exemplu'] }
    expect(place('1', ['2020-09-27', 'PARTIDUL SOCIAL DEMOCRAT'], ['2024-06-09', 'MIȘCAREA PENTRU EXEMPLU'])).toMatchObject({ status: 'changed', after: party })
    expect(place('1', ['2016-06-05', 'MIȘCAREA PENTRU EXEMPLU'], ['2024-06-09', 'MIȘCAREA PENTRU EXEMPLU'])).toMatchObject({ status: 'kept', before: party, after: party })
  })

  it('still reads a single organisation named „Uniunea pentru …" as itself', () => {
    const result = place('1', ['2004-06-20', 'UNIUNEA PENTRU RECONSTRUCTIA ROMANIEI'], ['2012-06-10', 'UNIUNEA PENTRU RECONSTRUCȚIA ROMÂNIEI'])
    expect(result).toMatchObject({ status: 'kept', before: { key: 'party:uniunea-pentru-reconstructia-romaniei' } })
  })
})

it('resolves one edition for ordinary mayoralties including repeats and unmatched places', () => {
  const general = day('2016-06-05', [1, 2], {
    siruta: ['1', '179132'], requestedCountyCode: 'CJ',
    unmatched: { count: 2, placeKeys: ['uat:3', 'uat:179132'] },
  })
  const edition = resolveMayoraltyEdition([day('2016-06-19', [2]), general])
  expect([...edition.places.keys()]).toEqual(['1'])
  expect(edition.places.get('1')?.winner?.key).toBe('pnl')
  expect([...edition.unmatched]).toEqual(['3'])
})

it('carries every line on the edition’s ballot, keyed as its winner would be, whether it won or not', () => {
  const edition = resolveMayoraltyEdition([day('2016-06-05', [2])])
  // Every competitor of the table stood; only PNL won here.
  expect(edition.places.get('1')?.winner?.key).toBe('pnl')
  expect(edition.stood).toEqual(new Set(['psd', 'pnl', 'ind', 'list:alianta-locala-exemplu', 'party:partidul-exemplu', 'party:partid-nou']))
})
