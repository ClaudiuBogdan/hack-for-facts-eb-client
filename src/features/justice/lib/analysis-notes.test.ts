import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_QUESTION, ICCJ_CODE, type Question } from './analysis-model'
import { analysisNotes, archiveText } from './analysis-notes'

// The page's language, pinned: the test environment activates none.
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const question = (patch: Partial<Question> = {}): Question => ({ ...DEFAULT_QUESTION, ...patch })

describe('the date', () => {
  it('dates the ÎCCJ’s archive alone: the portal’s cases stop on another day at each court', () => {
    expect(archiveText('iccj')).toBe('Date până la 24 iulie 2026')
    expect(archiveText('portal')).toBeNull()
    expect(archiveText('both')).toBeNull()
  })
})

describe('the caveats', () => {
  it('raises nothing for the bare question, and says what holds for every answer', () => {
    const { warnings, notes } = analysisNotes(DEFAULT_QUESTION)
    expect(warnings).toEqual([])
    expect(notes.join(' ')).toContain('nu neapărat data înregistrării')
    expect(notes.join(' ')).toContain('Arhiva Înaltei Curți e parțială')
  })

  it('warns of an incomplete year with why: the portal’s move, or where the archive stops', () => {
    for (const asked of [question({ year: 2026 }), question({ year: 2026, levels: ['tribunal'] })]) {
      const [warning] = analysisNotes(asked).warnings
      expect(warning).toContain('2026 e incomplet: din noiembrie 2026, instanțele trec pe rând la un portal nou')
      expect(warning).toContain('Nu se compară cu alți ani, iar instanțele rămase pe portalul vechi par mai încărcate decât celelalte.')
    }
    expect(analysisNotes(question({ year: 2026, courts: [ICCJ_CODE] })).warnings[0]).toBe('2026 e incomplet: arhiva se oprește la 24 iulie 2026.')
    expect(analysisNotes(question({ year: 2025 })).warnings).toEqual([])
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
