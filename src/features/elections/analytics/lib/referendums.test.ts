import { describe, expect, it } from 'vitest'
import { referendumCountiesResponseSchema, referendumsResponseSchema } from '@/schemas/elections-results'
import { ELECTIONS_REFERENDUMS } from '@/schemas/elections-search'
import { REFERENDUM_MAP_KEYS, REFERENDUM_QUESTIONS, referendumContestKey, referendumCountiesOf, referendumDaysOf } from './referendums'

const option = (label: string, value: number, percent: string | null, status = 'VERIFIED') => ({ measure: 'votes', value: String(value), status, share: percent === null ? null : { percent }, competitor: { kind: 'ballot_option', label } })
const count = (measure: string, value: number, includesDiaspora: boolean | null) => ({ measure, value: String(value), status: 'VERIFIED', issues: [], includesDiaspora })
const result = (yes: number, no: number, registered: number | null) => ({
  tallies: [option('Da', yes, ((100 * yes) / (yes + no)).toFixed(2)), option('Nu', no, ((100 * no) / (yes + no)).toFixed(2))],
  turnout: [...(registered === null ? [] : [count('registered', registered, false)]), count('voted', yes + no + 10, registered === null ? null : true)],
  participation: null,
})

describe('the referendums’ keys', () => {
  it('names every question’s ballot day and contest', () => {
    expect(Object.keys(REFERENDUM_QUESTIONS).sort()).toEqual([...ELECTIONS_REFERENDUMS].sort())
    expect(referendumContestKey('r2019b')).toBe('ro:referendum:2019:2019-05-26:referendum:q2:national')
    expect(referendumContestKey('r2007b')).toBe('ro:referendum:2007:2007-11-25:2007-11-25:referendum:q1:national')
    expect(REFERENDUM_MAP_KEYS).not.toContain('r1991')
    expect(REFERENDUM_MAP_KEYS).toHaveLength(9)
  })
})

describe('referendumDaysOf', () => {
  const raw = referendumsResponseSchema.parse({
    c_r2019a: { ballotQuestion: 'Prima întrebare?' },
    n_r2019a: result(600, 100, 18000),
    c_r2019b: { ballotQuestion: 'A doua întrebare?' },
    n_r2019b: result(500, 100, 18000),
    c_r1991: { ballotQuestion: null },
    n_r1991: result(800, 200, null),
    c_r2018: null,
    n_r2018: null,
  })
  const validity = (occurrence: string) => (occurrence.includes('2019') ? 'valid_consultative' : occurrence.includes('1991') ? 'valid_binding' : null)
  const days = referendumDaysOf(raw, validity)

  it('groups a day’s questions under one date and one validity, newest first', () => {
    expect(days.map((day) => day.day)).toEqual(['2019-05-26', '1991-12-08'])
    expect(days[0]?.validity).toBe('valid_consultative')
    expect(days[0]?.questions.map((question) => question.wording)).toEqual(['Prima întrebare?', 'A doua întrebare?'])
  })

  it('keeps the API’s shares, and counts with their base note; a question not read is left out, not zero', () => {
    const first = days[0]?.questions[0]
    expect(first).toMatchObject({ key: 'r2019a', yes: 0.8571, no: 0.1429, voted: 710, registered: 18000, notes: ['domestic-roll'], verified: true })
    expect(days.some((day) => day.questions.some((question) => question.key === 'r2018'))).toBe(false)
  })

  it('keeps a question whose wording is served although its result is not, and flags counts not verified', () => {
    const partial = referendumDaysOf(
      referendumsResponseSchema.parse({
        c_r2009a: { ballotQuestion: 'Prima?' },
        n_r2009a: null,
        c_r2009b: { ballotQuestion: 'A doua?' },
        n_r2009b: { ...result(500, 100, 18000), turnout: [{ ...count('registered', 18000, false), status: 'UNCHECKED' }, count('voted', 610, true)] },
      }),
      () => 'valid_consultative',
    )
    expect(partial[0]?.questions.map((question) => [question.key, question.wording, question.yes])).toEqual([
      ['r2009a', 'Prima?', null],
      ['r2009b', 'A doua?', expect.closeTo(0.8333, 6)],
    ])
    expect(partial[0]?.questions[1]?.verified).toBe(false)
  })

  it('reads 1991 without a register: who voted, nothing on the lists, no wording where none is served', () => {
    const q = days[1]?.questions[0]
    expect(q).toMatchObject({ key: 'r1991', wording: null, registered: null, voted: 1010, notes: [] })
  })
})

describe('referendumCountiesOf', () => {
  const county = (code: string, yes: string | null, rate: string | null) => ({
    place: { countyCode: code },
    tallies: [option('Da', 90, yes), option('Nu', 10, null)],
    turnout: [count('registered', 1000, false), count('voted', 400, true)],
    participation: rate === null ? null : { percent: rate },
  })

  it('reads the „Da” share and the served rate of each county', () => {
    const read = referendumCountiesOf(referendumCountiesResponseSchema.parse({ counties: { total: 2, hasMore: false, items: [county('CJ', '90.00', '41.20'), county('AB', '88.00', '39.00')] } }))
    expect(read.rated).toBe(true)
    expect(read.counties[0]).toMatchObject({ code: 'CJ', yes: 0.9, rate: expect.closeTo(0.412, 6), voted: 400, registered: 1000 })
  })

  it('keeps the counts where no rate is served, with their base note, and never a computed rate', () => {
    const read = referendumCountiesOf(referendumCountiesResponseSchema.parse({ counties: { total: 1, hasMore: false, items: [county('CJ', null, null)] } }))
    expect(read.rated).toBe(false)
    expect(read.counties[0]).toMatchObject({ yes: null, rate: null, voted: 400, registered: 1000, notes: ['domestic-roll'] })
    expect(read.notes).toEqual(['domestic-roll'])
  })
})
