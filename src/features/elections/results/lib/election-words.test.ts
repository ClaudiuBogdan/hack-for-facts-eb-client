import { i18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import type { ElectionEvent, ElectionOccurrence, ElectionResult } from '@/schemas/elections-catalog'
import { day, event, independent, result, turnout, votes } from '../../test/catalog-fixtures'
import { mayoraltyView, sourcesOf, viewOf, type View } from './election-views'
import { electionAnswer, electionFigures, electionTitle } from './election-words'

const format = { locale: 'ro' as const, n: (value: number) => new Intl.NumberFormat('ro').format(value), pct: (share: number, digits = 1) => `${(100 * share).toFixed(digits).replace('.', ',')} %`, points: String, signed: String }
const election = (family: ElectionEvent['family'], year: number, days: readonly (readonly [string, Partial<ElectionOccurrence>])[]): ElectionEvent =>
  event({ eventKey: `ro:${family}:${year}`, family, year, occurrences: days.map(([date, extra]) => day(date, { occurrenceKey: `ro:${family}:${year}:${date}`, eventKey: `ro:${family}:${year}`, ...extra })) })
const office = (...names: readonly string[]) => names.map((name) => ({ office: name, contests: 1, hasNationalTotals: name !== 'president' && name !== 'european_parliament' }))

/** Every result of the election, in the order its record gives them. */
const viewsOf = (held: ElectionEvent, results: readonly ElectionResult[]): readonly View[] =>
  sourcesOf(held).filter((source) => source.kind === 'result').map((source, index) => viewOf(source, results[index]!))
const say = (held: ElectionEvent, views: readonly View[], view = views[views.length - 1]!) => electionAnswer({ event: held, view, views, format })
const count = (held: ElectionEvent, views: readonly View[], view = views[views.length - 1]!) => electionFigures({ event: held, view, views, format }).map(({ value, label }) => `${value} ${label}`)
const seats = (label: string, value: string) => votes(label, value, null, { measure: 'mandates', allocationPhase: 'final' })

describe('what an election’s page says', () => {
  const rounds = election('presidential', 2019, [['2019-11-10', { offices: office('president') }], ['2019-11-24', { round: 'r2', kind: 'runoff', offices: office('president') }]])
  const round = (voted: string, ...rows: readonly (readonly [string, string, string])[]) => result({ tallies: rows.map(([name, value, percent]) => votes(independent(name), value, percent)), turnout: [turnout('voted', voted)] })
  const people = (...rows: readonly (readonly [string, string, string])[]) => round('9359673', ...rows)

  it('names who led the last presidential round, and how many voted in each', () => {
    const views = viewsOf(rounds, [people(['ANA EXEMPLU', '40', '40.00'], ['ION EXEMPLU', '35', '35.00'], ['DAN EXEMPLU', '25', '25.00']), round('10031762', ['ION EXEMPLU', '66', '66.00'], ['ANA EXEMPLU', '34', '34.00'])])
    expect(say(rounds, views)).toBe('Ion Exemplu a primit cele mai multe voturi în turul 2.')
    expect(count(rounds, views)).toEqual(['9,36 mil. au votat în turul 1', '10,03 mil. au votat în turul 2', '3 candidați în turul 1'])
  })

  it('says of an annulled round that it was annulled before it says who was ahead', () => {
    const held = election('presidential', 2024, [['2024-11-24', { status: 'annulled', offices: office('president') }]])
    expect(say(held, viewsOf(held, [people(['ANA EXEMPLU', '23', '22.94'], ['ION EXEMPLU', '19', '19.18'])]))).toBe('Turul 1 a fost anulat. La numărătoarea de dinaintea anulării, Ana Exemplu avea cele mai multe voturi: 22,94 %.')
    expect(say(held, viewsOf(held, [result({ tallies: [], race: null })]))).toBe('Alegerile au fost anulate.')
  })

  const parliament = election('parliamentary', 2020, [['2020-12-06', { offices: office('chamber', 'senate') }]])
  const lists = (...rows: readonly (readonly [string, string, string])[]) => result({ tallies: rows.map(([name, value, percent]) => votes(name, value, percent)), race: null, turnout: [turnout('voted', '6058625')] })

  it('names both chambers in one sentence, whether one list led them or two', () => {
    const psd = lists(['PARTIDUL SOCIAL DEMOCRAT', '29', '28.90'], ['ALIANȚA USR PLUS', '15', '15.37'])
    const plus = lists(['ALIANȚA USR PLUS', '31', '31.00'], ['PARTIDUL SOCIAL DEMOCRAT', '29', '29.00'])
    expect(say(parliament, viewsOf(parliament, [psd, psd]))).toBe('PSD a primit cele mai multe voturi la Cameră (28,90 %) și la Senat (28,90 %).')
    expect(say(parliament, viewsOf(parliament, [psd, plus]))).toBe('PSD a primit cele mai multe voturi la Cameră (28,90 %), iar Alianța USR PLUS la Senat (31,00 %).')
    // The Senate still being read, the Chamber speaks for itself.
    expect(say(parliament, viewsOf(parliament, [psd, psd]).slice(0, 1))).toBe('PSD a primit cele mai multe voturi la Cameră: 28,90 %.')
  })

  it('speaks of seats where no votes are in the data', () => {
    const views = viewsOf(parliament, [result({ tallies: [seats('FRONTUL SALVĂRII NAȚIONALE', '263'), seats('PARTIDUL NAȚIONAL LIBERAL', '29')], race: null, turnout: [] }), result({ tallies: [seats('FRONTUL SALVĂRII NAȚIONALE', '91'), seats('PARTIDUL NAȚIONAL LIBERAL', '10')], race: null, turnout: [] })])
    expect(say(parliament, views, views[0])).toBe('FSN a primit cele mai multe mandate la Cameră: 263. Voturile pe partide nu sunt în date.')
    expect(count(parliament, views, views[0])).toEqual(['292 mandate la Cameră', '101 mandate la Senat'])
  })

  it('says nothing where the figures settle nothing, and a tie as a tie', () => {
    const held = election('european', 2024, [['2024-06-09', { offices: office('european_parliament') }]])
    const two = (race: ElectionResult['race']) => viewsOf(held, [result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '40', '40.00'), votes('PARTIDUL NAȚIONAL LIBERAL', '40', '40.00')], race })])
    expect(say(held, two(null))).toBeNull()
    expect(say(held, two({ tied: true, marginVotes: '0', marginPoints: '0.00', issues: [] }))).toBe('Egalitate la voturi între primii doi.')
  })

  it('counts the mayoralties as won, and how many voted for the county councils', () => {
    const local = election('local', 2024, [['2024-06-09', { offices: office('mayor', 'county_council') }]])
    const [mayors, ...asked] = sourcesOf(local)
    if (mayors?.kind !== 'mayoralties') throw new Error('no mayoralties')
    const own = mayoraltyView(mayors, { lines: [{ key: 'psd', line: 'psd', name: 'PSD', value: 1677 }, { key: 'pnl', line: 'pnl', name: 'PNL', value: 1132 }], rest: 377, counted: 3186, missing: 0 })
    const councils = asked.filter((source) => source.kind === 'result').map((source) => viewOf(source, lists(['PARTIDUL SOCIAL DEMOCRAT', '33', '33.50'], ['PARTIDUL NAȚIONAL LIBERAL', '27', '27.60'])))
    expect(say(local, [own, ...councils], own)).toBe('PSD a câștigat cele mai multe primării.')
    expect(count(local, [own, ...councils], own)).toEqual(['3.186 primării cu rezultat', '6,06 mil. au votat la consiliile județene'])
    expect(say(local, councils, councils[0])).toBe('PSD a primit cele mai multe voturi pentru consiliile județene: 33,50 %.')
  })

  it('says a by-election voted in a few places before it gives any figure', () => {
    const partial = election('parliamentary', 2014, [['2014-05-25', { kind: 'partial', offices: office('chamber') }]])
    expect(electionTitle(i18n, partial)).toBe('Alegeri parlamentare parțiale 2014')
    expect(say(partial, viewsOf(partial, [lists(['ALIANȚA EXEMPLU', '39', '38.83'], ['PARTIDUL SOCIAL DEMOCRAT', '27', '27.25'])]))).toMatch(/^S-a votat doar în câteva locuri, nu în toată țara\. .* la Cameră: 38,83 %\.$/u)
  })

  it('never calls anyone elected or a winner of votes', () => {
    const views = viewsOf(rounds, [people(['ANA EXEMPLU', '60', '60.00'], ['ION EXEMPLU', '40', '40.00']), people(['ION EXEMPLU', '66', '66.00'], ['ANA EXEMPLU', '34', '34.00'])])
    expect(`${say(rounds, views)} ${say(rounds, views, views[0])}`).not.toMatch(/câștigat|ales|președinte/iu)
  })

  it('titles by-elections and one place’s referendum as such', () => {
    expect(electionTitle(i18n, election('local', 2025, [['2025-05-04', { kind: 'partial' }]]))).toBe('Alegeri locale parțiale 2025')
    expect(electionTitle(i18n, election('referendum', 2026, [['2026-06-14', {}]]), true)).toBe('Referendum local 2026')
    expect(electionTitle(i18n, election('referendum', 2019, [['2019-05-26', {}]]))).toBe('Referendum 2019')
    expect(electionTitle(i18n, rounds)).toMatch(/2019$/u)
  })
})
