import { describe, expect, it } from 'vitest'
import { isRecordedAsAdopted, roleContradictsSubject, type VoteRecord } from './final-vote-record'

type Link = NonNullable<VoteRecord['voteLinks']>[number]
type Step = NonNullable<NonNullable<Link['bill']>['events']>[number]
const DAY = '2026-03-10'
const step = (stepKind: string, changes: Partial<Step> = {}): Step => ({ eventDate: DAY, chamberCode: 'CD', stepKind, description: null, voteIdv: null, links: [], ...changes })
/** An invented vote of the Chamber on an invented bill. */
const vote = ({ pro = 200, against = 30, role = 'final_adoption', steps = [step('adopted')], link = {}, ...changes }: { readonly pro?: number | null; readonly against?: number | null; readonly role?: string; readonly steps?: readonly Step[]; readonly link?: Partial<Link> } & Partial<VoteRecord> = {}): VoteRecord => ({
  voteKey: 'cdep:1', chamber: 'camera_deputatilor', voteDate: DAY, voteSubject: null, tally: { pentru: pro, impotriva: against },
  voteLinks: [{ billKey: '1', role, resolutionStatus: 'linked', bill: { title: 'Proiect de Lege privind exemplele', events: [...steps] }, ...link }],
  ...changes,
})

describe('isRecordedAsAdopted', () => {
  it('needs the chamber\'s own step for this vote: of its day, or naming it', () => {
    expect(isRecordedAsAdopted(vote())).toBe(true)
    expect(isRecordedAsAdopted(vote({ chamber: 'senat', steps: [step('adopted', { chamberCode: 'SE' })] }))).toBe(true)
    expect(isRecordedAsAdopted(vote({ steps: [step('adopted', { eventDate: '2026-03-11', links: [{ targetKey: 'cdep:1' }] })] }))).toBe(true)
    expect(isRecordedAsAdopted(vote({ steps: [step('adopted', { eventDate: '2026-03-11', voteIdv: 1 })] }))).toBe(true)
    for (const steps of [[], [step('registered')], [step('tacit_adoption')], [step('adopted', { eventDate: '2026-03-11' })], [step('adopted', { chamberCode: 'SE' })], [step('adopted', { chamberCode: null })]]) {
      expect(isRecordedAsAdopted(vote({ steps })), JSON.stringify(steps)).toBe(false)
    }
  })

  it('needs a count that agrees: more votes for than against, and the one the step prints', () => {
    expect(isRecordedAsAdopted(vote({ pro: 30, against: 200 }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ pro: 30, against: 30 }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ pro: null }))).toBe(false)
    const printed = (text: string) => isRecordedAsAdopted(vote({ steps: [step('adopted', { description: `adoptat de Camera Deputatilor rezultat vot ${text}` })] }))
    expect(printed('pentru=200, contra=30, abtineri=1')).toBe(true)
    expect(printed('pentru=201, contra=30, abtineri=1')).toBe(false)
  })

  it('says nothing where the record says both, or a law that was refused for want of a majority', () => {
    expect(isRecordedAsAdopted(vote({ steps: [step('adopted'), step('rejected')] }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ steps: [step('adopted'), step('rejected', { chamberCode: null })] }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ steps: [step('rejected')] }))).toBe(false)
  })

  it('is about a final vote to adopt one bill, never about a rejection that passed', () => {
    expect(isRecordedAsAdopted(vote({ role: 'final_rejection', steps: [step('rejected')] }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ role: 'final_rejection' }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ role: 'amendment' }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ voteSubject: 'Vot final respingere' }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ link: { resolutionStatus: 'candidate' } }))).toBe(false)
    expect(isRecordedAsAdopted(vote({ voteLinks: [] }))).toBe(false)
    const [one] = vote().voteLinks!
    expect(isRecordedAsAdopted(vote({ voteLinks: [one!, { ...one!, billKey: '2' }] }))).toBe(false)
    const views = ['1', 'senat:1-2026'].map((billKey) => ({ ...one!, billKey, bill: { ...one!.bill!, dossierBillKeys: ['1', 'senat:1-2026'] } }))
    expect(isRecordedAsAdopted(vote({ voteLinks: views }))).toBe(true)
  })
})

describe('roleContradictsSubject', () => {
  it('compares two motions, and only where the subject states a final one', () => {
    expect(roleContradictsSubject('final_rejection', 'Vot final adoptare')).toBe(true)
    expect(roleContradictsSubject('final_adoption', 'Vot final adoptare')).toBe(false)
  })
})
