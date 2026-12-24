import { describe, expect, it } from 'vitest'
import { adoptionRecordOf, isRecordedAsAdopted, roleContradictsSubject, type VoteRecord } from './final-vote-record'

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

  it('is said of a bill on an ordinance only where the record says that the adopted text does what the title says', () => {
    const [approving, rejecting] = ['aprobarea', 'respingerea'].map((verb) => `Proiect de Lege pentru ${verb} Ordonanţei de urgenţă a Guvernului nr.1/2026 privind exemplele`)
    const adopted = (title: string, ...texts: readonly string[]) =>
      isRecordedAsAdopted(vote({ link: { bill: { title, events: texts.map((description) => step('adopted', { description })) } } }))
    const [approves, rejects, silent] = ['proiectul de lege pentru aprobarea ordonantei adoptat de Camera Deputatilor', 'proiectul de lege pentru respingerea ordonantei adoptat de Camera Deputatilor', 'adoptat de Camera Deputatilor']
    expect(adopted(approving!, approves!)).toBe(true)
    expect(adopted(rejecting!, rejects!)).toBe(true)
    expect(adopted(approving!, approves!, silent!)).toBe(true)
    // The chamber adopted the opposite of the title; its record does not say which; it says both.
    expect(adopted(approving!, rejects!)).toBe(false)
    expect(adopted(rejecting!, approves!)).toBe(false)
    expect(adopted(approving!, silent!)).toBe(false)
    expect(adopted(approving!, approves!, rejects!)).toBe(false)
    // A law that changes the one that approved an ordinance is no bill on an ordinance.
    expect(adopted('Proiect de Lege pentru modificarea Legii nr.2/2020 pentru aprobarea Ordonanţei de urgenţă nr.1/2019', silent!)).toBe(true)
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

describe('adoptionRecordOf: whose record says that the vote adopted the bill', () => {
  const from = (sourceBillKey: string | null, changes: Partial<Step> = {}) => step('adopted', { sourceBillKey, ...changes })
  const senate = (...steps: readonly Step[]) => adoptionRecordOf(vote({ chamber: 'senat', steps }))

  it('is the voting chamber\'s own, or the other\'s where only that one says it', () => {
    expect(adoptionRecordOf(vote({ steps: [from('1')] }))).toBe('cdep.ro')
    expect(senate(from('senat:1-2026', { chamberCode: 'SE' }))).toBe('senat.ro')
    // The steps of both records come together, whichever of them the vote is linked to.
    expect(senate(from('1', { chamberCode: 'SE' }), from('senat:1-2026', { chamberCode: 'SE' }))).toBe('senat.ro')
    expect(adoptionRecordOf(vote({ steps: [from('senat:1-2026'), from('1')] }))).toBe('cdep.ro')
    expect(senate(from('1', { chamberCode: 'SE' }), from('senat:1-2026', { eventDate: '2025-12-01', chamberCode: 'CD' }))).toBe('cdep.ro')
    expect(adoptionRecordOf(vote({ steps: [from('senat:1-2026')] }))).toBe('senat.ro')
  })

  it('is the voting chamber\'s own also where only the other\'s tells what the adopted text says of an ordinance', () => {
    const title = 'Proiect de Lege pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.1/2026'
    const on = (...events: readonly Step[]) => adoptionRecordOf(vote({ chamber: 'senat', link: { bill: { title, events: [...events] } } }))
    const own = from('senat:1-2026', { chamberCode: 'SE', description: 'adoptat de Senat' })
    const words = (says: string) => from('1', { chamberCode: 'SE', description: `proiectul de lege pentru ${says} ordonantei adoptat de Senat` })
    expect(on(own, words('aprobarea'))).toBe('senat.ro')
    expect(on(words('aprobarea'))).toBe('cdep.ro')
    expect(on(own, words('respingerea'))).toBeNull()
    expect(on(own)).toBeNull()
  })

  it('is no record that tells only of the other chamber, or of the vote\'s day', () => {
    const adopted = from('1', { chamberCode: 'SE' })
    expect(adoptionRecordOf(vote({ chamber: 'senat', steps: [adopted, from('senat:1-2026', { chamberCode: null })] }))).toBe('cdep.ro')
    expect(adoptionRecordOf(vote({ chamber: 'senat', steps: [adopted, from('senat:1-2026', { chamberCode: 'SE', stepKind: 'agenda_listing' })] }))).toBe('cdep.ro')
  })

  it('is none where the vote is not recorded as adopted, or nobody says whose the steps are', () => {
    expect(adoptionRecordOf(vote({ steps: [from(null)] }))).toBeNull()
    expect(adoptionRecordOf(vote({ steps: [from('1', { stepKind: 'rejected' })] }))).toBeNull()
  })

  it('is none for a joint sitting, whose vote is of no one chamber', () => {
    expect(adoptionRecordOf(vote({ chamber: 'comun', steps: [from('1', { links: [{ targetKey: 'cdep:1' }] })] }))).toBeNull()
  })
})

describe('roleContradictsSubject', () => {
  it('compares two motions, and only where the subject states a final one', () => {
    expect(roleContradictsSubject('final_rejection', 'Vot final adoptare')).toBe(true)
    expect(roleContradictsSubject('final_adoption', 'Vot final adoptare')).toBe(false)
  })
})
