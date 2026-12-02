import { describe, expect, it } from 'vitest'
import type { MayorTable } from '@/schemas/election-uat-table'
import { electionUatTableSchema, mayorTableSchema } from '@/schemas/election-uat-table'
import { compareMayoralties, keptShare, mayorFlows } from './mayoralties'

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

describe('mayoralty comparisons', () => {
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
    expect(flows.reduce((n, flow) => n + flow.count, 0)).toBe(5)
    expect(mayorFlows(result.places)).toContainEqual({ from: 'ind', to: 'pnl', count: 1 })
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
    expect(mayorFlows(result.places)).toEqual([{ from: 'psdpnl', to: 'psdpnl', count: 1 }])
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
      runnerUpVotes: counts, marginVotes: counts, marginPoints: [null, null], competitorCount: [1, null], actorVotes: [{ actorKey: 'ex', votes: counts }],
    })
    expect(full.registered).toEqual(['0', null])
    expect(full.actorVotes[0]?.votes).toEqual(['0', null])
    expect(full.awarded[0]).toBe(0)
  })
})
