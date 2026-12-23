import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_QUESTION, ICCJ_CODE, type Question } from './analysis-model'
import { JUSTICE_LAST_CAPTURE_YEAR } from './hub-years'
import { analysisNotes as notesOf, asOfOf, freshnessText, partYearText, runningYear, type SourceDates } from './analysis-notes'

// The page's language, pinned: the test environment activates none.
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const question = (patch: Partial<Question> = {}): Question => ({ ...DEFAULT_QUESTION, ...patch })
const DATES: SourceDates = { portal: '2026-12-21T21:36:47.997Z', iccj: '2026-07-24' }
/** The same sources once the portal's newest change falls in the next year. */
const NEXT_YEAR: SourceDates = { portal: '2027-01-02T20:00:00.000Z', iccj: '2026-07-24' }
const analysisNotes = (asked: Question, dates: SourceDates | null = DATES) => notesOf(asked, dates)

describe('the dates', () => {
  it('dates the portal’s cases by its last modification and the ÎCCJ’s by its archive, both when the question reads both', () => {
    expect(asOfOf('portal', DATES)).toBe(DATES.portal)
    expect(asOfOf('both', DATES)).toBe(DATES.portal)
    expect(asOfOf('iccj', DATES)).toBe(DATES.iccj)
    expect(freshnessText('portal', DATES)).toBe('Date până la 21 decembrie 2026')
    expect(freshnessText('iccj', DATES)).toBe('Date până la 24 iulie 2026')
    expect(freshnessText('both', DATES)).toBe('Date până la 21 decembrie 2026 (Înalta Curte: 24 iulie 2026)')
  })

  it('says nothing of a date it has not read, never an old one', () => {
    expect(asOfOf('portal', null)).toBeNull()
    expect(freshnessText('both', null)).toBeNull()
    expect(partYearText(2026, 'both', null)).toBeNull()
    expect(freshnessText('iccj', { portal: DATES.portal, iccj: null })).toBeNull()
    expect(freshnessText('both', { portal: DATES.portal, iccj: null })).toBe('Date până la 21 decembrie 2026')
  })

  it('names the month a year runs to only in the year of the source’s newest date', () => {
    expect(partYearText(2026, 'portal', DATES)).toBe('decembrie')
    expect(partYearText(2026, 'iccj', DATES)).toBe('iulie')
    expect(partYearText(2026, 'both', DATES)).toBe('decembrie; ÎCCJ: iulie')
    expect(partYearText(2025, 'both', DATES)).toBeNull()
    // In January the year before is over: never „2026 (până în ianuarie)".
    expect(partYearText(2026, 'portal', NEXT_YEAR)).toBeNull()
    expect(partYearText(2026, 'both', NEXT_YEAR)).toBeNull()
    expect(partYearText(2027, 'both', NEXT_YEAR)).toBe('ianuarie')
    // The archive that stopped in July still stops in July.
    expect(partYearText(2026, 'iccj', NEXT_YEAR)).toBe('iulie')
  })

  it('takes the year still running from the source’s newest date, and from the capture’s years while that is not read', () => {
    expect(runningYear(2026, 'both', DATES)).toBe(true)
    expect(runningYear(2026, 'both', NEXT_YEAR)).toBe(false)
    expect(runningYear(2026, 'iccj', NEXT_YEAR)).toBe(true)
    expect(runningYear(JUSTICE_LAST_CAPTURE_YEAR, 'both', null)).toBe(true)
    expect(runningYear(JUSTICE_LAST_CAPTURE_YEAR - 1, 'both', null)).toBe(false)
  })
})

describe('the caveats', () => {
  it('raises nothing for the bare question, and says what holds for every answer', () => {
    const { warnings, notes } = analysisNotes(DEFAULT_QUESTION)
    expect(warnings).toEqual([])
    expect(notes.join(' ')).toContain('nu neapărat data înregistrării')
    expect(notes.join(' ')).toContain('Arhiva Înaltei Curți e parțială')
  })

  it('warns of a part-year with its own source’s date, both when it reads both', () => {
    expect(analysisNotes(question({ year: 2026 })).warnings[0]).toContain('21 decembrie 2026 (Înalta Curte: 24 iulie 2026)')
    expect(analysisNotes(question({ year: 2026, levels: ['tribunal'] })).warnings[0]).toContain('se opresc la 21 decembrie 2026.')
    expect(analysisNotes(question({ year: 2026, courts: [ICCJ_CODE] })).warnings[0]).toContain('24 iulie 2026')
    // Over, once the portal's newest change is of the next year; still a part-year, undated, while the date is not read.
    expect(analysisNotes(question({ year: 2026 }), NEXT_YEAR).warnings).toEqual([])
    expect(analysisNotes(question({ year: JUSTICE_LAST_CAPTURE_YEAR }), null).warnings).toEqual([`${JUSTICE_LAST_CAPTURE_YEAR} e un an parțial. Nu se compară cu un an întreg.`])
  })

  it('explains the rate only where it is drawn: counties, in the residents’ year', () => {
    const rate = question({ dupa: 'judete', masura: 'locuitori' })
    expect(analysisNotes(rate).warnings.join(' ')).toContain('La 1.000 de locuitori')
    expect(analysisNotes({ ...rate, year: 2024 }).warnings).toEqual([])
  })

  it('warns of a partial year before the dense capture by the portal’s modification-date capture, not by activity (JC26-UI-01)', () => {
    const partial = analysisNotes(question({ year: 2007 })).warnings.join(' ')
    expect(partial).toContain('2007 e dinaintea preluării dense, din 2023')
    expect(partial).toContain('după data modificării dosarelor')
    expect(partial).toContain('o parte necunoscută')
    expect(partial).not.toContain('active')
    expect(analysisNotes(question({ year: 2023 })).warnings).toEqual([])
    // The ÎCCJ's archive alone keeps its own warning, not the portal's capture method.
    const iccj = analysisNotes(question({ year: 2007, levels: ['inalta_curte'] })).warnings.join(' ')
    expect(iccj).not.toContain('preluării dense')
    expect(iccj).toContain('anii ei nu se compară')
  })

  it('says the portal publishes the withheld outcomes only when the question reads the portal (JC26-API-03)', () => {
    expect(analysisNotes(DEFAULT_QUESTION).notes.join(' ')).toContain('deși portalul le publică')
    expect(analysisNotes(question({ levels: ['tribunal'] })).notes.join(' ')).toContain('deși portalul le publică')
    const iccj = analysisNotes(question({ levels: ['inalta_curte'] })).notes.join(' ')
    expect(iccj).toContain('nu sunt afișate aici')
    expect(iccj).not.toContain('portalul le publică')
  })

  it('warns that the ÎCCJ’s years do not compare when the question reads its archive alone', () => {
    expect(analysisNotes(question({ levels: ['inalta_curte'] })).warnings.join(' ')).toContain('anii ei nu se compară')
    expect(analysisNotes(question({ levels: ['tribunal'] })).notes.join(' ')).not.toContain('Înaltei Curți')
  })
})
