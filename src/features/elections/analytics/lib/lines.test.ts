import { describe, expect, it } from 'vitest'
import type { ElectionResultTally } from '@/schemas/elections-results'
import { ELECTIONS_MAP_PARTIES } from '@/schemas/elections-search'
import { NAMED_LINES, foldLines, leaderOf, lineOfCompetitor, normaliseLabel, total } from './lines'

const tally = (patch: Partial<ElectionResultTally> & { readonly competitor: ElectionResultTally['competitor'] }): ElectionResultTally => ({
  measure: 'mandates',
  allocationPhase: 'final',
  value: '1',
  status: 'UNCHECKED',
  issues: [],
  ...patch,
})
const party = (actorKey: string, value: string, status = 'UNCHECKED') => tally({ value, status, competitor: { kind: 'party', actorKey, label: actorKey.toUpperCase() } })

describe('lineOfCompetitor', () => {
  it('puts 2012’s only county-named USL list, Cluj’s, on USL', () => {
    expect(lineOfCompetitor({ kind: 'list', actorKey: null, label: 'UNIUNEA SOCIAL-LIBERALĂ CLUJ PSD+PNL' })).toBe('usl')
  })

  it('reads a party by its actor key and folds an unknown one into „Alte partide"', () => {
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'partidul-social-democrat', label: 'PARTIDUL SOCIAL DEMOCRAT' })).toBe('psd')
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'partidul-ecologist-roman', label: 'PARTIDUL ECOLOGIST ROMÂN' })).toBe('other')
  })

  it('reads the two alliances by their normalised ballot label, and no other list', () => {
    expect(normaliseLabel('ALIANȚA DREAPTA UNITĂ USR - PMP - FORȚA DREPTEI')).toBe('ALIANTA DREAPTA UNITA USR PMP FORTA DREPTEI')
    expect(lineOfCompetitor({ kind: 'list', actorKey: null, label: 'ALIANȚA DREAPTA UNITĂ USR - PMP - FORȚA DREPTEI' })).toBe('adu')
    expect(lineOfCompetitor({ kind: 'list', actorKey: null, label: 'Alianța Electorală PSD PNL' })).toBe('psdpnl')
    expect(lineOfCompetitor({ kind: 'list', actorKey: null, label: 'ALIANȚA ELECTORALĂ PSD-PUSL' })).toBe('other')
  })

  // Owner, 28 November 2026: the Partide lines, as the API serves those competitors (probed 29 November 2026).
  it('puts the 2020 list „Alianța USR PLUS" on USR and the European list „Alianța AUR" on AUR', () => {
    expect(lineOfCompetitor({ kind: 'list', actorKey: null, label: 'ALIANȚA USR PLUS' })).toBe('usr')
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'uniunea-salvati-romania', label: 'UNIUNEA SALVAȚI ROMÂNIA' })).toBe('usr')
    expect(lineOfCompetitor({ kind: 'list', actorKey: null, label: 'ALIANȚA AUR' })).toBe('aur')
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'alianta-pentru-unirea-romanilor', label: 'ALIANȚA PENTRU UNIREA ROMÂNILOR' })).toBe('aur')
  })

  it('gives SOS România and POT lines of their own', () => {
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'partidul-s-o-s-romania', label: 'PARTIDUL S.O.S. ROMÂNIA' })).toBe('sos')
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'partidul-oamenilor-tineri', label: 'PARTIDUL OAMENILOR TINERI' })).toBe('pot')
  })

  it('reads every independent as one line, whatever its key or label', () => {
    expect(lineOfCompetitor({ kind: 'independent', actorKey: 'partidul-social-democrat', label: 'A NAME' })).toBe('ind')
    expect(lineOfCompetitor({ kind: 'independents_bucket', actorKey: null, label: 'INDEPENDENT' })).toBe('ind')
  })
})

describe('foldLines', () => {
  it('sums each line, marks a line with a SUSPECT member, and orders by size with the independents and „Alte partide" last', () => {
    const rows = foldLines(
      [
        party('partidul-social-democrat', '10'),
        party('partidul-social-democrat', '5', 'SUSPECT'),
        party('partidul-national-liberal', '12'),
        party('partidul-ecologist-roman', '40'),
        tally({ value: '30', competitor: { kind: 'independents_bucket', actorKey: null, label: 'INDEPENDENT' } }),
      ],
      'mandates',
      'final',
    )
    expect(rows).toEqual([
      { line: 'psd', value: 15, suspect: true },
      { line: 'pnl', value: 12, suspect: false },
      { line: 'ind', value: 30, suspect: false },
      { line: 'other', value: 40, suspect: false },
    ])
    expect(total(rows)).toBe(97)
  })

  it('answers null for a place without such rows (missing, never zero) and keeps printed zero', () => {
    expect(foldLines([tally({ measure: 'votes', allocationPhase: 'none', competitor: { kind: 'party', actorKey: 'partidul-national-liberal', label: 'PNL' } })], 'mandates', 'final')).toBeNull()
    expect(foldLines([party('partidul-national-liberal', '0'), party('partidul-social-democrat', '2')], 'mandates', 'final')).toEqual([{ line: 'psd', value: 2, suspect: false }, { line: 'pnl', value: 0, suspect: false }])
    expect(total(null)).toBe(0)
  })

  it('never sums two allocation phases', () => {
    const tallies = [tally({ allocationPhase: 'man_1', value: '30', competitor: { kind: 'party', actorKey: 'partidul-national-liberal', label: 'PNL' } }), tally({ allocationPhase: 'man_2', value: '3', competitor: { kind: 'party', actorKey: 'partidul-national-liberal', label: 'PNL' } })]
    expect(foldLines(tallies, 'mandates', 'man_1')).toEqual([{ line: 'pnl', value: 30, suspect: false }])
    expect(foldLines(tallies, 'mandates', 'man_2')).toEqual([{ line: 'pnl', value: 3, suspect: false }])
  })
})

describe('leaderOf', () => {
  it('names the named line with the most, a tie as a tie, and nothing without figures', () => {
    expect(leaderOf([{ line: 'other', value: 50, suspect: false }, { line: 'psd', value: 9, suspect: false }, { line: 'pnl', value: 4, suspect: false }])).toBe('undetermined')
    expect(leaderOf([{ line: 'psd', value: 4, suspect: false }, { line: 'pnl', value: 4, suspect: false }, { line: 'other', value: 5, suspect: false }])).toBe('undetermined')
    expect(leaderOf([{ line: 'psd', value: 4, suspect: false }, { line: 'pnl', value: 4, suspect: false }])).toBe('tie')
    expect(leaderOf([{ line: 'ind', value: 11, suspect: false }, { line: 'psd', value: 9, suspect: false }])).toBe('undetermined')
    expect(leaderOf(null)).toBeNull()
  })
})

describe('the older elections’ lists, by ballot name (owner, 29 November 2026: as on the ballot)', () => {
  const list = (label: string) => lineOfCompetitor({ kind: 'list', actorKey: null, label })

  it('joins a list with a party’s own name to that party, diacritics and spacing aside', () => {
    expect(list('PARTIDUL SOCIAL DEMOCRAT')).toBe('psd')
    expect(list('PARTIDUL NAŢIONAL LIBERAL')).toBe('pnl')
    expect(list('UNIUNEA DEMOCRATĂ MAGHIARĂ DIN ROMÂNIA')).toBe('udmr')
    expect(list('ALIANȚA 2020 USR PLUS')).toBe('usr')
  })

  it('keeps alliances and renamed parties as lines of their own, and a small list in „Alte partide"', () => {
    expect(list('UNIUNEA SOCIAL LIBERALĂ')).toBe('usl')
    expect(list('ALIANTA "DREPTATE SI ADEVAR PNL- PD"')).toBe('da')
    expect(list('POLUL DEMOCRAT  SOCIAL DIN ROMANIA - P.D.S.R.')).toBe('pdsr2000')
    expect(list('FRONTUL DEMOCRAT AL SALVARII NATIONALE')).toBe('fdsn')
    expect(list('CONVENTIA DEMOCRATICA DIN ROMANIA')).toBe('cdr')
    expect(list('CONVENTIA DEMOCRATA ROMANA 2000')).toBe('cdr2000')
    expect(list('PARTIDUL ROMÂNIA UNITĂ')).toBe('other')
    expect(lineOfCompetitor({ kind: 'party', actorKey: 'partidul-democrat', label: 'PARTIDUL DEMOCRAT' })).toBe('pd')
  })

  it('joins the county councils’ lists to their parties by name; a county alliance stays in „Alte partide"', () => {
    expect(list('PARTIDUL PRO ROMÂNIA')).toBe('pro')
    expect(list('ALIANȚA PENTRU UNIREA ROMÂNILOR')).toBe('aur')
    expect(list('PARTIDUL ALIANȚA LIBERALILOR ȘI DEMOCRAȚILOR - ALDE')).toBe('alde')
    expect(list('PARTIDUL UMANIST DIN ROMANIA (SOCIAL LIBERAL)')).toBe('pur')
    expect(list('PARTIDUL  DEMOCRAT')).toBe('pd')
    expect(list('ALIANTA ELECTORALA PSD+ALDE DOLJ')).toBe('other')
    expect(list('ALIANȚA PNL USR PLUS')).toBe('other')
  })

  it('offers every named line on the map’s party key, and only those', () => {
    expect([...ELECTIONS_MAP_PARTIES].sort()).toEqual([...NAMED_LINES].sort())
  })
})
