import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { parliamentBillShareSchema, type BillShareStep, type ParliamentBillShare } from '@/features/parliament/api/graphql/parliament-share-queries'
import * as api from '@/features/parliament/api/parliament-share-api'
import { billShareModel, loadBillShare } from './bill'

/** Real bills, read once from the API (`parliamentBillShare`), with the steps that decide, receive or challenge. */
const READS = JSON.parse(readFileSync('src/server/share-images/templates/bill-reads.fixture.json', 'utf8')) as Record<string, unknown>
const bill = (id: string): ParliamentBillShare => parliamentBillShareSchema.parse(READS[id])
const NOW = new Date('2026-12-24T10:00:00Z')
const model = (of: ParliamentBillShare, locale: 'ro' | 'en' = 'ro', now = NOW) => billShareModel({ bill: of, locale, now })
/** The status, the line under it, and the way: „Senat, done: adoptat, feb. 2026". */
const said = (of: ParliamentBillShare, locale: 'ro' | 'en' = 'ro', now = NOW) => {
  const card = model(of, locale, now)
  return card && [card.status, card.line, ...card.path.map(({ name, state, words }) => `${name}, ${state}: ${words}`)]
}

const step = (chamberCode: string | null, stepKind: string | null, eventDate: string | null, description: string | null = null): BillShareStep => ({ chamberCode, stepKind, eventDate, description })
const [SENATE_ADOPTED, RECEIVED, CHAMBER_ADOPTED] = [step('SE', 'adopted', '2026-02-23'), step('CD', 'registered', '2026-03-02'), step('CD', 'adopted', '2026-05-20')]
/** An invented bill the Senate adopted and the Chamber, which decides, has received. */
const invented = (changes: Partial<ParliamentBillShare> = {}): ParliamentBillShare => ({
  billKey: '1', title: 'Proiect de Lege privind protecția exemplelor', plxNumber: 1, plxYear: 2026, senateNumber: 'L2', senateYear: 2026, statusText: 'la comisii', finalLawNumber: null, finalLawYear: null,
  decisionChamber: 'Camera Deputaţilor', dossierBillKeys: ['1'], events: [SENATE_ADOPTED, RECEIVED], ...changes,
})
const law = (changes: Partial<ParliamentBillShare> = {}) => invented({ statusText: 'Lege 3/2026', finalLawNumber: 3, finalLawYear: 2026, events: [SENATE_ADOPTED, CHAMBER_ADOPTED], ...changes })

describe('billShareModel: what a bill is about, and how far it has come', () => {
  it('says its kind, its number and its subject', () => {
    expect(model(bill('laCamera'))).toMatchObject({ source: 'cdep.ro, senat.ro', who: 'Proiect de lege, PL-x 104/2026', subjects: expect.arrayContaining([expect.stringMatching(/^Completarea OUG\s155\/2001/u)]) })
    expect(model(bill('respinsDefinitiv'))?.who).toBe('Propunere legislativă, PL-x 474/2023')
    expect(model(bill('laCamera'), 'en')?.who).toBe('Bill, PL-x 104/2026')
    expect(model(invented({ plxNumber: null }))?.who).toBe('Proiect de lege, L2/2026')
    expect(model(invented({ plxNumber: null, senateNumber: null }))?.who).toBe('Proiect de lege')
  })

  it('says of a bill in progress in which chamber it is, and what it waits for there', () => {
    expect(said(bill('laCamera'))).toEqual(['La Camera Deputaților', 'în comisii', 'Senat, done: tacit, feb. 2026', 'Camera, here: acum aici', 'Lege, ahead: încă nu'])
    expect(said(bill('laCamera'), 'en')).toEqual(['In the Chamber', 'in committee', 'Senate, done: tacitly, Feb 2026', 'Chamber, here: now here', 'Law, ahead: not yet'])
    // In the first of the two chambers.
    expect(said(invented({ decisionChamber: 'Senatul', events: [RECEIVED] }))).toEqual(['La Camera Deputaților', 'în comisii', 'Camera, here: acum aici', 'Senat, ahead: urmează', 'Lege, ahead: încă nu'])
    const line = (statusText: string) => model(invented({ statusText }))?.line
    expect(['raportdepus 12.11.2026', 'raport', 'pe ordinea de zi 5.10.2026', 'pe ordinea de zi', 'retrimisla comisii 29.10.2026', 'retrimis'].map(line)).toEqual([
      'raport depus, 12 nov. 2026', 'raport depus', 'pe ordinea de zi din 5 oct. 2026', 'pe ordinea de zi', 'în comisii', 'în comisii',
    ])
  })

  it('says of a law its number, and what each chamber did, a refusal by the first included', () => {
    expect(said(bill('lege'))).toEqual(['A devenit lege', 'Legea 204/2026', 'Senat, done: adoptat, oct. 2025', 'Camera, done: adoptat, mai 2026', 'Lege, done: 204/2026'])
    expect(said(bill('respinsApoiAdoptat'))?.slice(2)).toEqual(['Senat, refused: respins, sept. 2025', 'Camera, done: adoptat, mai 2026', 'Lege, done: 86/2026'])
    expect(said(bill('lege'), 'en')?.slice(0, 2)).toEqual(['Became law', 'Law 204/2026'])
  })

  it('says of a bill that ended how it ended', () => {
    expect(said(bill('respinsDefinitiv'))).toEqual(['Respins definitiv', null, 'Camera, refused: respins, nov. 2023', 'Senat, refused: respins, feb. 2024', 'Lege, ahead: nu'])
    expect(said(bill('retras'))).toEqual(['Retras', null, 'Camera, here: retras', 'Senat, ahead: null', 'Lege, ahead: nu'])
    expect(said(bill('retras'), 'en')?.slice(0, 3)).toEqual(['Withdrawn', null, 'Chamber, here: withdrawn'])
    expect(said(invented({ statusText: 'clasată' }))?.[0]).toBe('Clasat')
    const refused = (statusText: string) => model(invented({ statusText, events: [SENATE_ADOPTED, step('CD', 'rejected', '2026-05-20')] }))?.status
    expect(['respinsa', 'respins', 'respins de ambele camere', 'respinsdefinitiv 20.05.2026', 'respinsadefinitiv 20.05.2026', 'respins de o comisie'].map(refused)).toEqual(['Respins', 'Respins', 'Respins definitiv', 'Respins definitiv', 'Respins definitiv', undefined])
  })

  it('says of a bill the Chamber handed to the Senate that it was sent there, and nothing of what came of it', () => {
    // The source calls the procedure ended: in the Chamber it is, and the Senate takes the bill up under another number.
    expect(said(bill('incetat'))).toEqual(['Trimis la Senat', '20 apr. 2026', 'Camera, left: până în apr. 2026', 'Senat, sent: null', 'Lege, ahead: null'])
    expect(said(bill('incetat'), 'en')).toEqual(['Sent to the Senate', '20 Apr 2026', 'Chamber, left: until Apr 2026', 'Senate, sent: null', 'Law, ahead: null'])
    const HANDED = 'încetarea procedurii legislative prin desesizarea Camerei Deputatilor; înaintare la Senat. Notă'
    const ended = (events: readonly BillShareStep[], changes: Partial<ParliamentBillShare> = {}) => said(invented({ statusText: 'procedura legislativa încetata 11.06.2024', decisionChamber: 'Senatul', events: [RECEIVED, ...events], ...changes }))
    // The day of the step, else that of the status, else none.
    expect(ended([step('SE', null, '2026-06-09', HANDED), step('SE', 'registered', '2026-06-12')])?.slice(0, 3)).toEqual(['Trimis la Senat', '9 iun. 2026', 'Camera, left: până în iun. 2026'])
    expect(ended([step('SE', null, null, HANDED)])?.[1]).toBe('11 iun. 2024')
    expect(ended([step('SE', null, null, HANDED)], { statusText: 'procedura legislativa încetata' })?.slice(1, 3)).toEqual([null, 'Camera, left: null'])
    // Ended for another reason, or for none that the steps give, or decided on since: the section's card.
    expect(ended([])).toBeNull()
    expect(ended([step('SE', null, '2026-06-09', HANDED), step('CD', null, '2026-09-30', 'încetarea procedurii legislative prin respingere definitivă de către Camera Deputatilor')])).toBeNull()
    expect(ended([step('SE', null, '2026-06-09', HANDED), step('SE', 'rejected', '2026-09-30')])).toBeNull()
    expect(ended([step('CD', 'adopted', '2026-05-30'), step('SE', null, '2026-06-09', HANDED)])).toBeNull()
    expect(ended([step('SE', null, '2026-06-09', HANDED)], { decisionChamber: 'Camera Deputaţilor' })).toBeNull()
    // The Senate may send it back; what it did before is another matter.
    const BACK = 'plenul Senatului a aprobat trimiterea propunerii legislative la Camera Deputaţilor, ca primă cameră sesizată'
    expect(ended([step('SE', null, '2026-06-09', HANDED), step('SE', null, '2026-06-16', BACK)])).toBeNull()
    expect(ended([step('SE', null, '2026-06-09', HANDED), step('SE', null, '2026-05-16', BACK)])?.[1]).toBe('9 iun. 2026')
  })

  it('says of a chamber that let its term pass that it adopted tacitly: it did not vote', () => {
    expect(said(bill('tacit'))?.slice(2, 4)).toEqual(['Senat, done: tacit, mar. 2026', 'Camera, done: adoptat, mai 2026'])
    expect(said(bill('tacit'), 'en')?.[2]).toBe('Senate, done: tacitly, Mar 2026')
    for (const description of ['adoptat de Senat ca urmare a depăşirii termenului de adoptare', 'adoptat în condiţiile art.115 alin.(5) teza a III-a din Constituţie', 'potrivit art.75 alin.(2) teza a III-a din Constituţie', 'adoptată în condiţiile art.75 alin.2 teza a III a din C-ţia României']) {
      expect(said(law({ events: [step('SE', 'adopted', '2026-02-23', description), CHAMBER_ADOPTED] }))?.[2], description).toBe('Senat, done: tacit, feb. 2026')
    }
    // The two chambers' records date the same adoption some days apart, and only one of them says how it came; a vote months later is a vote.
    const later = (day: string) => said(law({ events: [step('SE', 'adopted', '2026-02-20', 'adoptat ca urmare a depăşirii termenului'), step('SE', 'adopted', day, 'adoptat de Senat'), step('CD', 'adopted', '2026-07-20')] }))?.[2]
    expect([later('2026-03-02'), later('2026-05-20')]).toEqual(['Senat, done: tacit, mar. 2026', 'Senat, done: adoptat, mai 2026'])
  })

  it('says of a bill waiting for its promulgation no more than that', () => {
    const waiting = (after: readonly BillShareStep[] = []) => said(invented({ statusText: 'la promulgare 3.06.2026', events: [SENATE_ADOPTED, CHAMBER_ADOPTED, ...after] }))
    expect(waiting()).toEqual(['La promulgare', null, 'Senat, done: adoptat, feb. 2026', 'Camera, done: adoptat, mai 2026', 'Lege, here: încă nu'])
    // Every law is laid out for this right; a challenge is another thing.
    expect(waiting([step('PA', 'promulgation', '2026-05-25', 'pentru exercitarea dreptului de sesizare asupra constitutionalității legii')])).not.toBeNull()
    expect(waiting([step('PA', null, '2026-06-11', 's-a depus sesizare de neconstituționalitate')])).toBeNull()
    expect(waiting([step('PA', null, null, 'Preşedintele României cere reexaminarea legii')])).toBeNull()
    expect(model(bill('laCurtea'))).toBeNull()
  })

  it('takes a longer term for a silent adoption for no decision', () => {
    // The source's rows of this kind say that the chamber gave itself more time.
    const events = [step('SE', 'tacit_adoption', '2026-10-14'), step('SE', 'registered', '2026-10-13')]
    expect(said(invented({ events }))?.slice(0, 4)).toEqual(['La Senat', 'în comisii', 'Senat, here: acum aici', 'Camera, ahead: urmează'])
  })

  it('says of a bill without a step in twelve months when the last one was, and since when it lies where it is', () => {
    // On the agenda of 25 October 2021, and an opinion came on 20 March 2025.
    expect(said(bill('faraMiscare'))).toEqual(['La Camera Deputaților', 'ultima mișcare: 20 mar. 2025', 'Senat, done: tacit, nov. 2019', 'Camera, here: aici din dec. 2019', 'Lege, ahead: încă nu'])
    expect(said(bill('faraMiscare'), 'en')?.slice(1, 4)).toEqual(['latest step: 20 Mar 2025', 'Senate, done: tacitly, Nov 2019', 'Chamber, here: since Dec 2019'])
    const line = (now: string, changes: Partial<ParliamentBillShare> = {}) => model(invented(changes), 'ro', new Date(now))?.line
    expect([line('2027-03-02T10:00:00Z'), line('2027-03-03T10:00:00Z')]).toEqual(['în comisii', 'ultima mișcare: 2 mar. 2026'])
    // The status may carry a later day than any step, a step a day to come; neither misleads.
    expect(line('2027-06-01T10:00:00Z', { statusText: 'raportdepus 12.11.2026' })).toBe('raport depus, 12 nov. 2026')
    expect(line('2027-06-01T10:00:00Z', { events: [SENATE_ADOPTED, RECEIVED, step('CD', 'amendment_deadline', '2027-09-01')] })).toBe('ultima mișcare: 2 mar. 2026')
    // A bill that ended does not lie still.
    expect(said(bill('retras'))?.slice(0, 2)).toEqual(['Retras', null])
  })
})

describe('billShareModel: an ordinance', () => {
  const title = 'Proiect de Lege privind aprobarea Ordonanţei de urgenţă a Guvernului nr.1/2026 pentru modificarea şi completarea Legii exemplelor'
  const [approving, rejecting] = ['proiectul de lege pentru aprobarea ordonantei de urgenta adoptat', 'proiectul de lege pentru respingerea ordonantei de urgenta adoptat']
  const ordinance = (senate: string | null, chamber: string | null, after: readonly BillShareStep[] = []) =>
    law({ title, events: [step('SE', 'adopted', '2026-02-23', senate), step('CD', 'adopted', '2026-05-20', chamber), ...after] })
  const subject = (of: ParliamentBillShare) => model(of)?.subjects[0]?.split('\u00a0')[0] ?? null

  it('is approved or rejected by the text that became law, whatever the title says', () => {
    expect(model(bill('ordonantaRespinsa'))?.subjects[0]).toMatch(/^Respingerea OUG\s136\/2024 pentru completarea OUG\s103\/2006/u)
    // The Senate let its term pass on the text as it came, which approved it.
    expect(said(bill('ordonantaRespinsa'))?.slice(2)).toEqual(['Senat, done: adoptat altfel, tacit', 'Camera, done: adoptat, oct. 2025', 'Lege, done: 176/2025'])
    expect(said(bill('ordonantaRespinsa'), 'en')?.[2]).toBe('Senate, done: differently, tacitly')
    expect(subject(ordinance(approving, approving))).toBe('Aprobarea OUG')
    expect(said(ordinance(approving, approving))?.[2]).toBe('Senat, done: adoptat, feb. 2026')
    expect(said(ordinance(rejecting, approving))?.[2]).toBe('Senat, done: adoptat altfel')
    expect(subject(ordinance('adoptat de Senat ca urmare a depasirii termenului de adoptare', approving))).toBe('Aprobarea OUG')
    expect(said(ordinance('adoptat de Senat ca urmare a depasirii termenului de adoptare', rejecting))?.[2]).toBe('Senat, done: adoptat altfel, tacit')
  })

  it('has no card where the steps do not say which, or not the same', () => {
    expect(subject(ordinance(approving, null))).toBeNull()
    expect(subject(ordinance(null, rejecting))).toBeNull()
    expect(subject(ordinance(null, approving))).toBe('Aprobarea OUG')
    // One record of a day approves it, the other rejects it; and a law that came back was adopted in the other form.
    expect(subject(ordinance(approving, approving, [step(null, null, '2026-05-20', 'cu titlul: Lege pentru respingerea Ordonanţei de urgenţă, adoptată')]))).toBeNull()
    expect(subject(ordinance(approving, approving, [step('SE', null, '2026-07-01', 'legea pentru respingerea ordonantei adoptata de Senat (ca urmare a cererii de reexaminare)')]))).toBeNull()
    expect(subject(ordinance(approving, approving, [step('SE', 'adopted', '2026-07-01', 'legea pentru aprobarea ordonantei adoptata de Senat')]))).toBe('Aprobarea OUG')
  })

  it('is approved where the Chamber\'s record is silent and its committees asked for it shortly before', () => {
    expect(said(bill('ordonantaCuRaport'))?.slice(1)).toEqual(['Legea 14/2026', 'Senat, done: adoptat, sept. 2025', 'Camera, done: adoptat, dec. 2025', 'Lege, done: 14/2026'])
    expect(subject(bill('ordonantaCuRaport'))).toBe('Aprobarea OG')
    const report = (day: string, words: string, chamber: string | null = 'CD') => step(chamber, chamber === 'SE' ? 'report_filed' : 'report_received', day, words)
    const FAVOURABLE = 'primire raport favorabil aprobării Ordonanţei de urgenţă (4 amend. respinse) de la: Comisia exemplelor'
    const witnessed = (...reports: readonly BillShareStep[]) => subject(ordinance(approving, null, reports))
    expect(witnessed(report('2026-05-06', FAVOURABLE))).toBe('Aprobarea OUG')
    expect(witnessed(report('2026-05-06', 'primire raport favorabil de la: Comisia exemplelor', null))).toBe('Aprobarea OUG')
    // A chamber that votes long after its committees has changed its mind more than once.
    expect([witnessed(report('2026-02-19', FAVOURABLE)), witnessed(report('2026-02-18', FAVOURABLE))]).toEqual(['Aprobarea OUG', null])
    // One filed after the vote, one that says nothing, and any that asks to reject, but not one of a later round.
    expect(witnessed(report('2026-05-21', FAVOURABLE))).toBeNull()
    expect(witnessed(report('2026-05-06', 'primire raport (nr.5) de la: Comisia exemplelor'))).toBeNull()
    expect(witnessed(report('2026-05-06', FAVOURABLE), report('2026-08-10', 'primire raport de respingere de la: Comisia exemplelor'))).toBe('Aprobarea OUG')
    expect(witnessed(report('2026-05-06', FAVOURABLE), report('2024-01-10', 'primire raport de respingere de la: Comisia exemplelor', null))).toBeNull()
    // Not for a text that rejected the ordinance before, in the title or in the first chamber.
    expect(subject(ordinance(rejecting, null, [report('2026-05-06', FAVOURABLE)]))).toBeNull()
    const rejectingTitle = title.replace('aprobarea', 'respingerea')
    for (const senate of [rejecting, approving]) expect(model({ ...ordinance(senate, null, [report('2026-05-06', FAVOURABLE)]), title: rejectingTitle })).toBeNull()
  })

  it('takes no report for the word of the Senate: its committees were wrong too often', () => {
    const reports = [step('SE', 'report_filed', '2026-05-15', 'depune raportul cu nr. 7-favorabil Raportul comisiei sesizate în fond'), step(null, 'report_received', '2026-05-15', 'primire raport favorabil de la: Comisia exemplelor')]
    const senateLast = invented({ title, statusText: 'Lege 3/2026', finalLawNumber: 3, finalLawYear: 2026, decisionChamber: 'Senatul', events: [step('CD', 'adopted', '2026-02-23', approving), step('SE', 'adopted', '2026-05-20'), ...reports] })
    expect(model(senateLast)).toBeNull()
    expect(subject(ordinance(approving, null, [reports[0]!]))).toBeNull()
  })

  it('is what the first chamber adopted while the second has it', () => {
    const at = (description: string | null) => subject(invented({ title, events: [step('SE', 'adopted', '2026-02-23', description), RECEIVED] }))
    expect([at(approving), at(rejecting), at(null)]).toEqual(['Aprobarea OUG', 'Respingerea OUG', null])
    // By the passing of the term it adopted the bill as it came.
    expect(at('adoptat de Senat ca urmare a depasirii termenului de adoptare')).toBe('Aprobarea OUG')
    expect(subject(invented({ title, decisionChamber: 'Senatul', events: [RECEIVED] }))).toBe('Aprobarea OUG')
  })
})

describe('billShareModel: the section\'s card where the steps, the title and the status do not tell one story', () => {
  it('has none without a title, a known status or one chamber that decides', () => {
    expect(model(invented({ title: ' ' }))).toBeNull()
    for (const statusText of [null, '- 12.10.2020', 'în reexaminare', 'aviz neconstituțional']) expect(model(invented({ statusText })), String(statusText)).toBeNull()
    expect(model(invented({ decisionChamber: null }))).toBeNull()
    // Both chambers together: there is no first and no second.
    expect(model(law({ decisionChamber: 'Camera Deputaţilor + Senatul' }))).toBeNull()
    expect(model(bill('impreuna'))).toBeNull()
  })

  it('has none where a chamber\'s last decision speaks against the status, or is missing', () => {
    const REFUSED = step('CD', 'rejected', '2026-05-20')
    expect(model(bill('reexaminat'))).toBeNull()
    expect(model(invented({ events: [SENATE_ADOPTED, CHAMBER_ADOPTED] }))).toBeNull()
    expect(model(invented({ events: [SENATE_ADOPTED, RECEIVED, REFUSED] }))).toBeNull()
    expect(model(invented({ statusText: 'respinsa', events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(invented({ statusText: 'respinsa', events: [REFUSED] }))).toBeNull()
    expect(model(invented({ statusText: 'la promulgare', events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, REFUSED] }))).toBeNull()
    expect(model(law({ events: [CHAMBER_ADOPTED] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, CHAMBER_ADOPTED, step('CD', 'rejected', '2026-05-20')] }))).toBeNull()
    expect(model(invented({ decisionChamber: 'Senatul', events: [step('CD', 'registered', '2026-02-01'), step('CD', 'adopted', '2026-02-23'), step('CD', 'rejected', '2026-02-23')] }))).toBeNull()
  })

  it('says of a new law whose last decision has no day yet that the chamber adopted it: a law is', () => {
    expect(said(bill('legeFaraPas'))).toEqual(['A devenit lege', 'Legea 179/2026', 'Senat, done: adoptat, aug. 2026', 'Camera, done: adoptat', 'Lege, done: 179/2026'])
    expect(said(law({ events: [SENATE_ADOPTED, RECEIVED] }))?.[3]).toBe('Camera, done: adoptat')
    expect(said(law({ events: [step('SE', 'rejected', '2026-02-23'), RECEIVED] }), 'en')?.slice(2, 4)).toEqual(['Senate, refused: rejected, Feb 2026', 'Chamber, done: adopted'])
    // Only where the chamber received the bill after the first one decided, and nothing speaks against it.
    expect(model(law({ events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, step('CD', 'registered', '2026-02-01')] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, RECEIVED, step('CD', 'rejected', null)] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, RECEIVED, step('PA', null, '2026-07-01', 'cerere de reexaminare')] }))).toBeNull()
    expect(model(law({ finalLawYear: 2025, events: [SENATE_ADOPTED, RECEIVED] }))).toBeNull()
    expect(model(invented({ statusText: 'la promulgare', events: [SENATE_ADOPTED, RECEIVED] }))).toBeNull()
  })

  it('tells the decisions in the order they were made, however the source lists them', () => {
    // The Senate decided again on a law that came back: its word before the Chamber's is the one on the way.
    expect(said(law({ events: [step('SE', 'adopted', '2026-06-30'), CHAMBER_ADOPTED, SENATE_ADOPTED] }))?.slice(2, 4)).toEqual(['Senat, done: adoptat, feb. 2026', 'Camera, done: adoptat, mai 2026'])
    expect(said(law({ events: [CHAMBER_ADOPTED, step('CD', 'adopted', '2026-04-01'), SENATE_ADOPTED] }))?.[3]).toBe('Camera, done: adoptat, mai 2026')
    expect(model(law({ events: [step('SE', 'adopted', '2026-06-30'), CHAMBER_ADOPTED] }))).toBeNull()
    expect(model(law({ finalLawYear: 2025 }))).toBeNull()
  })

  it('has none where a chamber decided one way and then the other, and nothing in between says why', () => {
    const refused = (...steps: readonly BillShareStep[]) => model(invented({ statusText: 'respinsa', events: [...steps, step('CD', 'rejected', '2026-09-20')] }))
    const [ADOPTED, REJECTED] = [step('SE', 'adopted', '2025-09-09'), step('SE', 'rejected', '2026-03-08')]
    expect(refused(ADOPTED, REJECTED)).toBeNull()
    expect(refused(ADOPTED, step('PA', null, '2025-12-01', 'cerere de reexaminare'), REJECTED)?.path[0]?.words).toBe('respins, mar. 2026')
    // Of a law that came back the source gives the decision no kind: only its words say that it went the other way.
    const BACK = 'legea este respinsă de către Senat rezultat vot (pentru respingere): pentru=93'
    expect(refused(ADOPTED, step('SE', null, '2026-03-30', BACK))).toBeNull()
    expect(refused(REJECTED, step('SE', null, '2026-03-30', BACK))?.path[0]?.words).toBe('respins, mar. 2026')
    expect(refused(step('SE', null, '2025-08-30', BACK), ADOPTED)?.path[0]?.words).toBe('adoptat, sept. 2025')
    expect(model(law({ events: [step('SE', 'rejected', '2026-02-23'), CHAMBER_ADOPTED, step('SE', null, '2026-06-10', 'legea a fost reexaminată de Senat Forma adoptată de Senat')] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, CHAMBER_ADOPTED, step('CD', null, '2026-06-10', BACK)] }))).toBeNull()
  })

  it('has none for a bill in progress that was challenged or came back', () => {
    expect(model(invented({ events: [SENATE_ADOPTED, RECEIVED, step('PA', null, '2026-04-01', 'cerere de reexaminare')] }))).toBeNull()
  })

  it('has none for a bill the order of the chambers puts elsewhere than its own steps', () => {
    // The source names the Chamber as the deciding one, and records it as the first: the bill is not at the Senate.
    expect(model(bill('primaCameraAltfel'))).toBeNull()
    expect(model(invented({ events: [RECEIVED] }))).toBeNull()
    expect(model(invented({ events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(invented({ events: [step('SE', 'registered', '2026-02-01'), RECEIVED] }))).toBeNull()
  })
})

describe('loadBillShare', () => {
  it('reads one bill, and fails with a failed read', async () => {
    const read = vi.spyOn(api, 'fetchParliamentBillShare').mockResolvedValueOnce(bill('lege')).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('no answer'))
    const load = () => loadBillShare({ params: { billId: '22619' }, locale: 'ro', signal: new AbortController().signal })
    expect((await load())?.status).toBe('A devenit lege')
    expect(read).toHaveBeenLastCalledWith('22619', expect.any(AbortSignal))
    expect(await load()).toBeNull()
    await expect(load()).rejects.toThrow('no answer')
    read.mockRestore()
  })
})
