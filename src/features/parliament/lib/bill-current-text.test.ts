import { describe, expect, it } from 'vitest'
import { currentBillText, type BillTextStep } from './bill-current-text'

const CHAMBER = '7733'
const SENATE = 'senat:998-2006'
const file = (name: string) => `https://www.senat.ro/legis/PDF/${name}.PDF`

/** A dated step with the files it carries, each as [file name, the source's words]. */
function step(eventDate: string | null, files: readonly (readonly [string, string])[], more: Partial<BillTextStep> = {}): BillTextStep {
  return { sourceBillKey: SENATE, position: 1, eventDate, description: 'pas', docs: files.map(([name, text]) => ({ href: file(name), kind: 'pdf', text })), ...more }
}

const INITIATOR = step('2006-10-12', [['FG', 'forma iniţiatorului'], ['EM', 'expunerea de motive']])
const SENATE_TEXT = step('2007-03-20', [['FS', 'forma adoptată de Senat'], ['AD', 'adresa prin care forma adoptată este transmisă']], { stepKind: 'adopted' })
const CHAMBER_TEXT = step('2007-06-10', [['CD', 'Forma adoptată de Cameră']], { stepKind: 'adopted' })
const SENT_TEXT = step('2007-06-15', [['LP', 'forma trimisă la promulgare']], { stepKind: 'promulgation' })
const PROMULGATED_TEXT = step('2007-06-29', [['FP', 'forma promulgată'], ['AFP', 'adresa pentru forma promulgată']], { stepKind: 'promulgation' })

const text = (events: readonly BillTextStep[], isLaw = false, carriedFinalVoteDays: readonly string[] = []) => currentBillText({ events, isLaw, carriedFinalVoteDays })

describe('currentBillText', () => {
  it.each([
    ['the initiator’s form while nothing is adopted', [INITIATOR], false, 'FG', 'Forma iniţiatorului'],
    // The two chambers' records come one after the other, not in the order of the days.
    ['the text the last chamber adopted', [CHAMBER_TEXT, INITIATOR, SENATE_TEXT], false, 'CD', 'Forma adoptată de Cameră'],
    ['the text sent for promulgation, of a law', [INITIATOR, SENATE_TEXT, CHAMBER_TEXT, SENT_TEXT], true, 'LP', 'Forma trimisă la promulgare'],
    ['the promulgated text, before every other', [PROMULGATED_TEXT, INITIATOR, SENATE_TEXT, SENT_TEXT], true, 'FP', 'Forma promulgată'],
  ])('is %s', (_, events, isLaw, name, label) => {
    expect(text(events, isLaw)).toEqual({ url: file(name), label })
  })

  it('keeps the adopted text when the second chamber files the initiator’s form again', () => {
    const filedAgain = step('2007-04-02', [['FG2', 'forma iniţiatorului']])
    expect(text([INITIATOR, SENATE_TEXT, filedAgain])?.url).toBe(file('FS'))
  })

  it('takes the promulgated text without a day', () => {
    expect(text([SENT_TEXT, { ...PROMULGATED_TEXT, eventDate: null }], true)?.url).toBe(file('FP'))
  })

  it('reads a file on its own row, dated by the step it hangs from in the same record', () => {
    const rows: BillTextStep[] = [
      step('2007-06-10', [['CD', '']], { sourceBillKey: CHAMBER, position: 5, stepKind: 'adopted' }),
      step(null, [['CD', '']], { sourceBillKey: CHAMBER, position: 6, rowKind: 'attachment', parentPosition: 5, description: 'Forma adoptată de Cameră' }),
      step('2001-01-01', [], { sourceBillKey: SENATE, position: 5 }),
    ]
    expect(text([SENATE_TEXT, ...rows])).toEqual({ url: file('CD'), label: 'Forma adoptată de Cameră' })
  })

  it.each([
    ['only reports, opinions and letters', [step('2007-05-02', [['CR', 'raportul comisiei sesizate în fond'], ['AA', 'adresa pentru forma de semnat pentru promulgare'], ['X', 'Comisia pentru reformă şi privatizare']])], false],
    ['a chamber adopted later than the text', [INITIATOR, SENATE_TEXT, { ...CHAMBER_TEXT, docs: null }], false],
    ['the first chamber’s text is missing and the initiator’s form is filed again', [{ ...SENATE_TEXT, docs: null }, step('2007-04-02', [['FG2', 'forma iniţiatorului']])], false],
    ['a law was adopted again after it was sent for promulgation', [SENATE_TEXT, SENT_TEXT, step('2008-03-01', [], { stepKind: 'adopted' })], true],
    ['it was sent for promulgation and is not a law', [INITIATOR, SENATE_TEXT, SENT_TEXT], false],
    ['a law’s final text is missing', [INITIATOR, SENATE_TEXT, CHAMBER_TEXT], true],
    ['the address is not a web address', [{ ...SENATE_TEXT, docs: [{ href: 'javascript:void(0)', text: 'forma adoptată de Senat' }] }], false],
    ['the files have an unknown shape', [{ ...SENATE_TEXT, docs: { href: 'x' } }], false],
    ['there are no steps', [], false],
  ])('is nothing when %s', (_, events, isLaw) => {
    expect(text(events, isLaw)).toBeUndefined()
  })

  it('keeps the last text through a later rejection', () => {
    const rejected = step('2008-02-01', [], { stepKind: 'rejected' })
    expect(text([INITIATOR, SENATE_TEXT, rejected])?.url).toBe(file('FS'))
  })

  it('is nothing after a carried final vote that the steps do not hold yet', () => {
    expect(text([INITIATOR, SENATE_TEXT], false, ['2008-02-01'])).toBeUndefined()
    expect(text([INITIATOR, SENATE_TEXT], false, ['2007-03-20'])?.url).toBe(file('FS'))
  })

  it('keeps the text when the steps say the carried vote rejected the bill, for want of a larger majority', () => {
    const rejected = step('2010-10-25', [], { stepKind: 'rejected' })
    expect(text([INITIATOR, rejected], false, ['2010-10-25'])?.url).toBe(file('FG'))
  })
})
