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
    expect(model(bill('laCamera'))).toMatchObject({ source: 'cdep.ro', otherSource: 'senat.ro', who: 'Proiect de lege, PL-x 104/2026', subjects: expect.arrayContaining([expect.stringMatching(/^Completarea OUG\s155\/2001/u)]) })
    expect(model(bill('respinsDefinitiv'))?.who).toBe('Propunere legislativă, PL-x 474/2023')
    expect(model(bill('laCamera'), 'en')?.who).toBe('Bill, PL-x 104/2026')
    expect(model(invented({ plxNumber: null }))?.who).toBe('Proiect de lege, L2/2026')
    expect(model(invented({ plxNumber: null, senateNumber: null }))?.who).toBe('Proiect de lege')
  })

  it('says of a bill in progress in which chamber it is, and what it waits for there', () => {
    expect(said(bill('laCamera'))).toEqual(['La Camera Deputaților', 'în comisii', 'Senat, done: fără vot, feb. 2026', 'Camera, here: acum aici', 'Lege, ahead: încă nu'])
    expect(said(bill('laCamera'), 'en')).toEqual(['In the Chamber', 'in committee', 'Senate, done: no vote, Feb 2026', 'Chamber, here: now here', 'Law, ahead: not yet'])
    // In the first of the two chambers.
    expect(said(invented({ decisionChamber: 'Senatul', events: [RECEIVED] }))).toEqual(['La Camera Deputaților', 'în comisii', 'Camera, here: acum aici', 'Senat, ahead: urmează', 'Lege, ahead: încă nu'])
    const line = (statusText: string) => model(invented({ statusText }))?.line
    expect(['raportdepus 12.11.2026', 'raport', 'pe ordinea de zi 5.10.2026', 'pe ordinea de zi', 'retrimisla comisii 29.10.2026', 'retrimis'].map(line)).toEqual([
      'raport depus, 12 nov. 2026', 'raport depus', 'pe ordinea de zi din 5 oct. 2026', 'pe ordinea de zi', 'în comisii', 'în comisii',
    ])
  })

  it('says of a law its number, and what each chamber did, a refusal by the first included', () => {
    expect(said(bill('respinsApoiAdoptat'))).toEqual(['A devenit lege', 'Legea 86/2026', 'Senat, refused: respins, sept. 2025', 'Camera, done: adoptat, mai 2026', 'Lege, done: 86/2026'])
    expect(said(bill('respinsApoiAdoptat'), 'en')?.slice(0, 2)).toEqual(['Became law', 'Law 86/2026'])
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

  it('says of a chamber that let its term pass that there was no vote', () => {
    expect(said(bill('tacit'))?.slice(2, 4)).toEqual(['Senat, done: fără vot, mar. 2026', 'Camera, done: adoptat, mai 2026'])
    expect(said(bill('tacit'), 'en')?.[2]).toBe('Senate, done: no vote, Mar 2026')
    for (const description of ['adoptat de Senat ca urmare a depăşirii termenului de adoptare', 'adoptat în condiţiile art.115 alin.(5) teza a III-a din Constituţie', 'potrivit art.75 alin.(2) teza a III-a din Constituţie', 'adoptată în condiţiile art.75 alin.2 teza a III a din C-ţia României']) {
      expect(said(law({ events: [step('SE', 'adopted', '2026-02-23', description), CHAMBER_ADOPTED] }))?.[2], description).toBe('Senat, done: fără vot, feb. 2026')
    }
    // The two chambers' records date the same adoption some days apart, and only one of them says how it came; a count is a vote.
    const later = (day: string, words = 'adoptat de Senat') => said(law({ events: [step('SE', 'adopted', '2026-02-20', 'adoptat ca urmare a depăşirii termenului'), step('SE', 'adopted', day, words), step('CD', 'adopted', '2026-07-20')] }))?.[2]
    expect([later('2026-03-02'), later('2026-05-20')]).toEqual(['Senat, done: fără vot, feb. 2026', 'Senat, done: fără vot, feb. 2026'])
    expect(later('2026-05-20', 'adoptat de Senat rezultat vot pentru= 50 contra=1')).toBe('Senat, done: adoptat, mai 2026')
    // One without a kind that lost its first word, a day before the bare one.
    expect(said(law({ events: [step('SE', null, '2026-02-23', 'de Senat (adoptat în condiţiile art.75 alin.(2) teza a III-a din Constituţia României, republicată)'), step('SE', 'adopted', '2026-02-24', 'adoptat de Senat Forma adoptată de Senat'), CHAMBER_ADOPTED] }))?.[2]).toBe('Senat, done: fără vot, feb. 2026')
    const [first, noted] = [step('SE', 'adopted', '2026-01-30', 'adoptat în condiţiile art.75 alin.(2) teza a III-a'), step('SE', 'adopted', '2026-02-23', 'adoptat ca urmare a depăşirii termenului')]
    expect(said(law({ events: [first, noted, CHAMBER_ADOPTED] }))?.[2]).toBe('Senat, done: fără vot, ian. 2026')
    // Here 58 days lie between the two records, and the later one is bare.
    expect(said(bill('tacitApoiNotat'))?.[2]).toBe('Senat, done: fără vot, dec. 2019')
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
    const read = { ...bill('faraMiscare'), sourceUpdatedAt: '2026-12-09' }
    expect(said(read)).toEqual(['La Camera Deputaților', 'ultima mișcare: 20 mar. 2025', 'Senat, done: fără vot, nov. 2019', 'Camera, here: aici din dec. 2019', 'Lege, ahead: încă nu'])
    expect(said(read, 'en')?.slice(1, 4)).toEqual(['latest step: 20 Mar 2025', 'Senate, done: no vote, Nov 2019', 'Chamber, here: since Dec 2019'])
    const line = (now: string, changes: Partial<ParliamentBillShare> = {}) => model(invented(changes), 'ro', new Date(now))?.line
    expect([line('2027-03-02T10:00:00Z'), line('2027-03-03T10:00:00Z')]).toEqual(['în comisii', 'ultima mișcare: 2 mar. 2026'])
    // The status may carry a later day than any step, a step a day to come; neither misleads.
    expect(line('2027-06-01T10:00:00Z', { statusText: 'raportdepus 12.11.2026' })).toBe('raport depus, 12 nov. 2026')
    expect(line('2027-06-01T10:00:00Z', { events: [SENATE_ADOPTED, RECEIVED, step('CD', 'amendment_deadline', '2027-09-01')] })).toBe('ultima mișcare: 2 mar. 2026')
    // A bill that ended does not lie still.
    expect(said(bill('retras'))?.slice(0, 2)).toEqual(['Retras', null])
  })
})

describe('billShareModel: a record older than the bill', () => {
  it('has none for a bill with a final vote later than its last step: what the record says is no longer so', () => {
    // Both „la comisii" by their steps, both adopted by the Chamber on 9 December 2026.
    for (const [id, who] of [['votatDupaPasi', 'Proiect de lege, PL-x 507/2025'], ['votatDupaPasi2', 'Propunere legislativă, PL-x 555/2025']] as const) {
      expect(model(bill(id)), id).toBeNull()
      expect(model({ ...bill(id), voteLinks: [] })?.who, id).toBe(who)
    }
    // „Respinsă" by the source, and a later vote in the Senate „adoptat": neither word is on a card.
    for (const id of ['altCuvant', 'altCuvant2']) expect(model(bill(id)), id).toBeNull()
    const voted = (role: string | null, voteDate: string | null) => model(invented({ voteLinks: [{ role, vote: { voteDate } }] }))
    expect([voted('final_adoption', '2026-03-03'), voted('final_rejection', '2026-03-03T10:00:00Z')]).toEqual([null, null])
    // The vote the last step tells of, one on an amendment, one without a day.
    for (const other of [voted('final_adoption', '2026-03-02'), voted('amendment', '2026-03-03'), voted('final_adoption', null)]) expect(other?.status).toBe('La Camera Deputaților')
    // The number of a law wins over a later vote; the step its record lacks has no month, also where the vote has one.
    const numbered = law({ events: [SENATE_ADOPTED, RECEIVED], voteLinks: [{ role: 'final_adoption', vote: { voteDate: '2026-07-01' } }] })
    expect(said(numbered)).toEqual(['A devenit lege', 'Legea 3/2026', 'Senat, done: adoptat, feb. 2026', 'Camera, done: adoptat', 'Lege, done: 3/2026'])
  })

  it('says of which day the state of a bill on its way is, when the record is more than thirty days old', () => {
    const read = (sourceUpdatedAt: string | null, changes: Partial<ParliamentBillShare> = {}, locale: 'ro' | 'en' = 'ro') => model(invented({ sourceUpdatedAt, ...changes }), locale)
    expect(read('2026-06-17 19:22:44.706921+00')).toMatchObject({ line: 'la 17 iun. 2026: în comisii', path: [{}, { words: 'aici la 17 iun. 2026', short: 'aici în iun. 2026' }, {}] })
    expect(read('2026-06-17 19:22:44.706921+00', {}, 'en')).toMatchObject({ line: 'as of 17 Jun 2026: in committee', path: [{}, { words: 'here on 17 Jun 2026', short: 'here in Jun 2026' }, {}] })
    const line = (day: string | null, changes: Partial<ParliamentBillShare> = {}) => read(day, changes)?.line
    expect([line('2026-11-24 09:00:00+00'), line('2026-11-23 09:00:00+00'), line(null)]).toEqual(['în comisii', 'la 23 nov. 2026: în comisii', 'în comisii'])
    // The day of the record, not that of the report or of the agenda.
    expect(line('2026-06-17', { statusText: 'raportdepus 12.05.2026' })).toBe('la 17 iun. 2026: raport depus')
    expect(line('2026-06-17', { statusText: 'pe ordinea de zi 18.05.2026' })).toBe('la 17 iun. 2026: pe ordinea de zi')
    expect(read('2026-06-17', { statusText: 'la promulgare 3.06.2026', events: [SENATE_ADOPTED, CHAMBER_ADOPTED] })?.line).toBe('la 17 iun. 2026')
    // Nothing moved for a year when it was read.
    expect(said(bill('faraMiscare'))?.slice(1, 4)).toEqual(['la 17 iun. 2026: ultima mișcare 20 mar. 2025', 'Senat, done: fără vot, nov. 2019', 'Camera, here: aici din dec. 2019'])
    expect(model(bill('faraMiscare'), 'en')?.line).toBe('as of 17 Jun 2026: latest step 20 Mar 2025')
    // A bill that ended stays as it is.
    expect(read('2026-06-17', { statusText: 'respinsa', events: [SENATE_ADOPTED, step('CD', 'rejected', '2026-05-20')] })?.line).toBeNull()
    expect(model(law({ sourceUpdatedAt: '2026-06-17' }))?.line).toBe('Legea 3/2026')
    expect(said(bill('retras'))?.slice(0, 3)).toEqual(['Retras', null, 'Camera, here: retras'])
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
    expect(said(bill('ordonantaRespinsa'))?.slice(2)).toEqual(['Senat, done: aprobare, fără vot', 'Camera, done: respingere, oct. 2025', 'Lege, done: 176/2025'])
    expect(said(bill('ordonantaRespinsa'), 'en')?.slice(2, 4)).toEqual(['Senate, done: approval, no vote', 'Chamber, done: rejection, Oct 2025'])
    expect(subject(ordinance(approving, approving))).toBe('Aprobarea OUG')
    expect(said(ordinance(approving, approving))?.[2]).toBe('Senat, done: adoptat, feb. 2026')
    // What each chamber wanted, with its month; the year alone where that is too long for the arrow.
    expect(said(ordinance(rejecting, approving))?.slice(2, 4)).toEqual(['Senat, done: respingere, feb. 2026', 'Camera, done: aprobare, mai 2026'])
    expect(model(ordinance(rejecting, approving))?.path.map(({ short }) => short)).toEqual(['respingere, 2026', 'aprobare, 2026', undefined])
    expect(subject(ordinance('adoptat de Senat ca urmare a depasirii termenului de adoptare', approving))).toBe('Aprobarea OUG')
    expect(said(ordinance('adoptat de Senat ca urmare a depasirii termenului de adoptare', rejecting))?.[2]).toBe('Senat, done: aprobare, fără vot')
  })

  it('has no card where the steps do not say which, or not the same', () => {
    expect(subject(ordinance(approving, null))).toBeNull()
    expect(subject(ordinance(null, rejecting))).toBeNull()
    expect(subject(ordinance(null, approving))).toBe('Aprobarea OUG')
    expect(said(ordinance(null, approving))?.[2]).toBe('Senat, done: adoptat, feb. 2026')
    // One record of a day approves it, the other rejects it; and a law that came back was adopted in the other form.
    expect(subject(ordinance(approving, approving, [step(null, null, '2026-05-20', 'cu titlul: Lege pentru respingerea Ordonanţei de urgenţă, adoptată')]))).toBeNull()
    expect(subject(ordinance(approving, approving, [step('SE', null, '2026-07-01', 'legea pentru respingerea ordonantei adoptata de Senat (ca urmare a cererii de reexaminare)')]))).toBeNull()
    expect(subject(ordinance(approving, approving, [step('SE', 'adopted', '2026-07-01', 'legea pentru aprobarea ordonantei adoptata de Senat')]))).toBeNull()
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

describe('billShareModel: a law that came back', () => {
  const ACT = step('PA', null, '2026-06-11', 'Preşedintele României cere reexaminarea legii')
  const NAMES = ['Senat, done: null', 'Camera, done: null']
  const back = (...acts: readonly BillShareStep[]) => said(law({ events: [SENATE_ADOPTED, RECEIVED, CHAMBER_ADOPTED, ...acts] }))?.slice(2, 4)

  it('is one that was asked back by the President or challenged at the Constitutional Court, by any word of its steps', () => {
    for (const words of [
      'Preşedintele României solicită reexaminarea;cererea de reexaminare este înaintată Senatului', 'legea a fost reexaminată de Senat', 'Înregistrat la Senat pentru reexaminare cu nr.L2', 'legea pentru aprobarea ordonantei adoptata de Senat (ca urmare a cererii de reexaminare)',
      's-a depus sesizare de neconstituţionalitate; autor: 50 deputati', 'Curtea Constituţională acceptă obiecţiunile de neconstituţionalitate(Decizia nr.1/ 11/06/2026)', 'plenul Senatului respinge obiecţiunile Preşedintelui României',
    ]) expect(back(step('PA', null, null, words)), words).toEqual(NAMES)
    // Every law is laid out for this right, and chambers have objectives.
    for (const words of ['pentru exercitarea dreptului de sesizare asupra constituţionalităţii legii', 'realizarea unor obiective de interes naţional', null]) {
      expect(back(step('PA', 'promulgation', '2026-05-25', words)), String(words)).toEqual(['Senat, done: adoptat, feb. 2026', 'Camera, done: adoptat, mai 2026'])
    }
  })

  it('has its number and its chambers by name, and nothing of what they decided or when', () => {
    expect(said({ ...bill('lege'), voteLinks: [] })).toEqual(['A devenit lege', 'Legea 204/2026', ...NAMES, 'Lege, done: 204/2026'])
    for (const id of ['camerePeRand', 'inapoi', 'adouaOara']) expect(model(bill(id))?.path.map(({ state, words }) => `${state}: ${words}`).slice(0, 2), id).toEqual(['done: null', 'done: null'])
    expect(said(bill('reexaminat'))).toEqual(['Respins definitiv', null, ...NAMES, 'Lege, ahead: nu'])
    expect(back(ACT, step('SE', 'rejected', '2026-07-01'), step('CD', 'adopted', '2026-09-01'))).toEqual(NAMES)
  })

  it('is about the text adopted last, where the texts differ the one of the chamber that decides', () => {
    expect(model(bill('adouaOara'))?.subjects[0]).toMatch(/^Aprobarea OUG/u)
    expect(model(bill('aceleasiCamere'))?.subjects[0]).toMatch(/^Respingerea OUG/u)
    const ordinance = (title: string, ...texts: readonly (readonly [string, 'aprobarea' | 'respingerea' | null])[]) => ({
      title: `Proiect de Lege privind ${title} Ordonanţei de urgenţă a Guvernului nr.1/2026 pentru modificarea Legii exemplelor`,
      events: [...texts.map(([chamber, text], index) => step(chamber, index > 1 && text ? null : 'adopted', `2026-0${index + 1}-10`, text ? `legea pentru ${text} ordonantei de urgenta adoptata de ${chamber === 'SE' ? 'Senat' : 'Camera Deputatilor'}` : 'adoptat')), ACT],
    })
    const subject = (changes: Partial<ParliamentBillShare>) => model(law(changes))?.subjects[0]?.split('\u00a0')[0] ?? null
    expect(subject(ordinance('aprobarea', ['SE', 'aprobarea'], ['CD', 'aprobarea'], ['SE', 'respingerea'], ['CD', 'respingerea']))).toBe('Respingerea OUG')
    expect(subject(ordinance('respingerea', ['SE', 'aprobarea'], ['CD', null]))).toBe('Aprobarea OUG')
    // However the source lists them.
    const { title, events } = ordinance('aprobarea', ['SE', 'aprobarea'], ['CD', 'aprobarea'], ['SE', 'respingerea'], ['CD', 'respingerea'])
    expect(subject({ title, events: [...events].reverse() })).toBe('Respingerea OUG')
    // The last word of the chamber that decides is not in the record, or does not say which; and no text at all.
    expect(subject(ordinance('aprobarea', ['SE', 'aprobarea'], ['CD', 'aprobarea'], ['SE', 'respingerea']))).toBeNull()
    expect(subject(ordinance('aprobarea', ['SE', 'aprobarea'], ['CD', 'respingerea'], ['CD', null]))).toBeNull()
    expect(subject(ordinance('aprobarea', ['SE', null], ['CD', null]))).toBeNull()
    // Refused after it came back: the law they refused, not the title.
    const refused = ordinance('aprobarea', ['SE', 'respingerea'], ['CD', 'respingerea'])
    expect(model(invented({ ...refused, statusText: 'respins' }))?.subjects[0]).toMatch(/^Respingerea OUG/u)
  })

  it('has no card on its way: nobody can say from its steps whose turn it is', () => {
    for (const statusText of ['la comisii', 'la promulgare 3.06.2026', 'retrasa']) expect(model(invented({ statusText, events: [SENATE_ADOPTED, RECEIVED, CHAMBER_ADOPTED, ACT] })), statusText).toBeNull()
  })
})

describe('billShareModel: a law adopted under another title', () => {
  const filed = 'Propunere legislativă pentru abrogarea art. 5 din Legea nr.1/2020 privind exemplele'
  const adoptedAs = (words: string, chamber = 'CD') => model(law({ title: filed, events: [SENATE_ADOPTED, step(chamber, 'adopted', '2026-05-20', words), ...(chamber === 'CD' ? [] : [CHAMBER_ADOPTED])] }))?.subjects[0]?.replace(/\u00a0/gu, ' ')

  it('is about what was adopted', () => {
    expect(model(bill('altTitlu'))?.subjects[0]).toMatch(/^Modificarea Legii\s50\/1991/u)
    expect(adoptedAs('adoptat de Camera Deputatilor titlu: PL pentru modificarea Legii nr.1/2020 privind exemplele rezultat vot pentru=199')).toBe('Modificarea Legii 1/2020 privind exemplele')
    // Each chamber gave it a title: the last one's.
    const both = [step('SE', 'adopted', '2026-02-23', 'cu titlul: „Lege pentru suspendarea art.5 din Legea nr.1/2020”'), step('CD', 'adopted', '2026-05-20', 'titlu: PL pentru modificarea Legii nr.1/2020')]
    expect(model(law({ title: filed, events: both }))?.subjects[0]).toMatch(/^Modificarea/u)
    // Each has brackets or marks of its own inside the title.
    expect(adoptedAs('adoptat de Camera Deputatilor titlu: Lege pentru modificarea art. 1 alin. (1) pct. 3 din Legea nr.1/2020 privind exemplele rezultat vot pentru=244')).toBe('Modificarea art. 1 alin. (1) pct. 3 din Legea 1/2020 privind exemplele')
    expect(adoptedAs('adoptata de Camera Deputatilor titlu: Pl pentru modificarea lit. b) şi c) ale art.10 din Legea nr.1/2020 consultati stenograma')).toBe('Modificarea lit. b) și c) ale art. 10 din Legea 1/2020')
    expect(adoptedAs('adoptat de Camera Deputatilor pentru= 50 (cu titlul: proiect de lege pentru modificarea Legii nr.1/2020 (republicată)) adresa prin care')).toBe('Modificarea Legii 1/2020 (republicată)')
    expect(adoptedAs('titlu: Legea completarea Legii nr.1/2020 rezultat vot pentru=199')).toBe('Completarea Legii 1/2020')
    expect(adoptedAs('adoptat de Camera Deputatilor cu titlul: „Lege pentru modificarea Legii nr.1/2020”„ rezultat vot pentru=286')).toBe('Modificarea Legii 1/2020')
    expect(adoptedAs('adoptat de Camera Deputatilor titlu: PL privind promovarea exemplelor prin Programul "Exemplu la ţară" rezultat vot pentru=286')).toBe('Promovarea exemplelor prin Programul "Exemplu la țară"')
  })

  it('is no card where the record prints another title of it that the card cannot show', () => {
    // Cut off by the source; misspelt; without the word that begins it; of no act in particular; or no title.
    for (const title of ['PL pentru modificarea Legii nr.1/2020 privind (...)', 'Lege pentru modificarea Legii nr.1/2020 privind exemplele...', 'PL pentru modificare și completarea Legeii nr.1/2020', 'Pl exemplelor din România', 'Lege pentru modificarea şi completarea unor acte normative', 'PL privind modificarea unor acte normative', 'exemplul'])
      expect(adoptedAs(`adoptat de Camera Deputatilor titlu: ${title} rezultat vot pentru=199`), title).toBeUndefined()
    // The last chamber's word counts, whatever the first one's was.
    const events = [step('SE', 'adopted', '2026-02-23', 'cu titlul: „Lege pentru modificarea Legii nr.1/2020”'), step('CD', 'adopted', '2026-05-20', 'titlu: "Lege pentru recunoaşterea exemplelor din…"')]
    expect(model(law({ title: filed, events }))).toBeNull()
  })

  it('is about its own title where the record prints the beginning of that one', () => {
    expect(adoptedAs('adoptat de Camera Deputatilor cu titlul: "Lege pentru abrogarea art. 5 din Legea nr.1/2020…"')).toMatch(/^Abrogarea art/u)
  })

  it('shows a title that begins with no such word whole, under the name of its paper, as it does a filed one', () => {
    expect(adoptedAs('adoptata de Camera Deputatilor titlu: Lege privind industria exemplelor, precum și pentru modificarea și completarea unor acte normative')).toBe('Propunere legislativă privind industria exemplelor, precum și pentru modificarea și completarea unor acte normative')
    const rules = (words: string) => model(law({ title: 'Proiect de Lege privind regulile de folosire a exemplelor sălbatice din pădure', events: [SENATE_ADOPTED, step('CD', 'adopted', '2026-05-20', words)] }))?.subjects[0]
    expect(rules('titlu: PL privind regulile de folosire a exemplelor din pădure')).toBe('Proiect de Lege privind regulile de folosire a exemplelor din pădure')
    // One record calls the paper by another name: the title is the same.
    for (const same of ['"Propunere legislativă privind regulile de folosire a exemplelor sălbatice din pădure"', '"Propunere legislativă privind regulile de folosire a exemplelor…"']) expect(rules(`cu titlul: ${same}`), same).toBe('Proiect de Lege privind regulile de folosire a exemplelor sălbatice din pădure')
  })

  it('takes the letters from the record that kept them, and from its own title where that says the same', () => {
    const [bare, kept] = [step(null, 'adopted', '2026-05-20', 'adoptat de Camera Deputatilor titlu: Lege pentru modificarea Legii educatiei nr.1/2020'), step('CD', 'adopted', '2026-05-20', 'titlu: Lege pentru modificarea Legii educaţiei nr.1/2020')]
    const chamberOnly = step('CD', 'adopted', '2026-05-20')
    for (const [title, ...rows] of [[filed, bare, kept], ['Lege pentru modificarea Legii educaţiei nr.1/2020', bare, chamberOnly]] as const) {
      expect(model(law({ title, events: [SENATE_ADOPTED, ...rows] }))?.subjects[0]).toMatch(/^Modificarea Legii educației/u)
    }
  })

  it('keeps its own title until it is adopted by both', () => {
    // Nor is the title of a text that was refused the law's.
    expect(adoptedAs('adoptat de Camera Deputatilor')).toMatch(/^Abrogarea art/u)
    const refused = step('SE', 'rejected', '2026-02-23', 'respins de Senat titlu: Lege pentru modificarea Legii nr.1/2020')
    expect(model(law({ title: filed, events: [refused, CHAMBER_ADOPTED] }))?.subjects[0]).toMatch(/^Abrogarea art/u)

    const events = [step('SE', 'adopted', '2026-02-23', 'adoptat de Senat titlu: Lege pentru modificarea Legii nr.1/2020'), RECEIVED]
    expect(model(invented({ title: filed, events }))?.subjects[0]).toMatch(/^Abrogarea art/u)
  })

  it('names no article whose small figure the source prints as a plain one', () => {
    // „alin. (2¹)" stands as „alin.(2 1 )", and in the other record of the same day as „alin.(21)".
    const twice = law({ title: filed, events: [SENATE_ADOPTED, step(null, 'adopted', '2026-05-20', 'adoptat de Camera Deputatilor titlu: Lege pentru modificarea alin.(21) al art.27 din Legea nr.1/2020'), step('CD', 'adopted', '2026-05-20', 'titlu: Lege pentru modificarea alin.(2 1 ) al art.27 din Legea nr.1/2020')] })
    expect(model(twice)?.subjects[0]?.replace(/\u00a0/gu, ' ')).toBe('Modificarea Legii 1/2020')
    expect(adoptedAs('titlu: Lege pentru abrogarea art.11 5 din Legea nr.1/2020')).toBe('Abrogarea unor prevederi din Legea 1/2020')
    expect(adoptedAs('cu titlul: „Lege pentru modificarea art.(24 indice 1) din Legea nr.1/2020”')).toBe('Modificarea art. (24 indice 1) din Legea 1/2020')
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
    expect(model(invented({ events: [SENATE_ADOPTED, CHAMBER_ADOPTED] }))).toBeNull()
    expect(model(invented({ events: [SENATE_ADOPTED, RECEIVED, REFUSED] }))).toBeNull()
    expect(model(invented({ statusText: 'respinsa', events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(invented({ statusText: 'respinsa', events: [SENATE_ADOPTED, CHAMBER_ADOPTED] }))).toBeNull()
    // Of an ordinance: the one adopted the other text, and the other refused it.
    const [title, other] = ['Proiect de Lege privind aprobarea Ordonanţei de urgenţă a Guvernului nr.1/2026', step('SE', 'adopted', '2026-02-23', 'proiectul de lege pentru respingerea ordonantei de urgenta adoptat')]
    expect(model(invented({ title, statusText: 'respinsa', events: [other, REFUSED] }))).toBeNull()
    expect(model(invented({ statusText: 'respinsa', events: [REFUSED] }))).toBeNull()
    expect(model(invented({ statusText: 'la promulgare', events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, REFUSED] }))).toBeNull()
    expect(model(law({ events: [CHAMBER_ADOPTED] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, CHAMBER_ADOPTED, step('CD', 'rejected', '2026-05-20')] }))).toBeNull()
    expect(model(invented({ decisionChamber: 'Senatul', events: [step('CD', 'registered', '2026-02-01'), step('CD', 'adopted', '2026-02-23'), step('CD', 'rejected', '2026-02-23')] }))).toBeNull()
  })

  it('says of a new law whose last decision has no day yet that the chamber adopted it: a law is', () => {
    expect(said(bill('legeFaraPas'))).toEqual(['A devenit lege', 'Legea 181/2026', 'Senat, done: adoptat, aug. 2026', 'Camera, done: adoptat', 'Lege, done: 181/2026'])
    expect(said(law({ events: [SENATE_ADOPTED, RECEIVED] }))?.[3]).toBe('Camera, done: adoptat')
    expect(said(law({ events: [step('SE', 'rejected', '2026-02-23'), RECEIVED] }), 'en')?.slice(2, 4)).toEqual(['Senate, refused: rejected, Feb 2026', 'Chamber, done: adopted'])
    // Only where the chamber received the bill after the first one decided, and nothing speaks against it.
    expect(model(law({ events: [SENATE_ADOPTED] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, step('CD', 'registered', '2026-02-01')] }))).toBeNull()
    expect(model(law({ events: [SENATE_ADOPTED, RECEIVED, step('CD', 'rejected', null)] }))).toBeNull()
    expect(model(law({ finalLawYear: 2025, events: [SENATE_ADOPTED, RECEIVED] }))).toBeNull()
    expect(model(invented({ statusText: 'la promulgare', events: [SENATE_ADOPTED, RECEIVED] }))).toBeNull()
  })

  it('tells the decisions in the order they were made, however the source lists them', () => {
    expect(said(law({ events: [CHAMBER_ADOPTED, SENATE_ADOPTED] }))?.slice(2, 4)).toEqual(['Senat, done: adoptat, feb. 2026', 'Camera, done: adoptat, mai 2026'])
    // A row without a day says none.
    expect(said(law({ events: [step('SE', 'adopted', null), SENATE_ADOPTED, CHAMBER_ADOPTED] }))?.[2]).toBe('Senat, done: adoptat, feb. 2026')
    // Written down again after the other chamber decided: the day of the count stands.
    expect(said(bill('randRepetat'))?.slice(2, 4)).toEqual(['Senat, done: adoptat, nov. 2013', 'Camera, done: adoptat, mai 2014'])
    const counted = step('SE', 'adopted', '2026-02-23', 'adoptat de Senat rezultat vot pentru= 80 contra=3')
    expect(said(law({ events: [step('SE', 'adopted', '2026-06-30'), CHAMBER_ADOPTED, counted] }))?.[2]).toBe('Senat, done: adoptat, feb. 2026')
    // On one day the term passed in the Senat and the Chamber counted its votes, in a row without a chamber.
    const [term, count] = [step('SE', 'adopted', '2026-05-20', 'adoptat ca urmare a depasirii termenului'), step(null, 'adopted', '2026-05-20', 'adoptat de Camera Deputatilor rezultat vot pentru= 200 contra=3')]
    expect(said(law({ events: [term, CHAMBER_ADOPTED, count] }))?.slice(2, 4)).toEqual(['Senat, done: fără vot, mai 2026', 'Camera, done: adoptat, mai 2026'])
    // The Chamber's vote had no majority; the term passed on the same day.
    const failed = step(null, 'vote', '2026-02-23', 'vot final adoptare - fără majoritate calificată rezultat vot: pentru=130 contra=62 Forma adoptată de Cameră')
    expect(said(law({ decisionChamber: 'Senatul', events: [step('CD', 'adopted', '2026-02-23', 'adoptat ca urmare a depasirii termenului'), failed, step('SE', 'adopted', '2026-05-20')] }))?.[2]).toBe('Camera, done: adoptat, feb. 2026')
    expect(said(law({ events: [CHAMBER_ADOPTED, step('CD', 'adopted', '2026-04-01'), SENATE_ADOPTED] }))?.[3]).toBe('Camera, done: adoptat, mai 2026')
    expect(model(law({ events: [step('SE', 'adopted', '2026-06-30'), CHAMBER_ADOPTED] }))).toBeNull()
    expect(model(law({ finalLawYear: 2025 }))).toBeNull()
  })

  it('has none where a chamber decided one way and then the other, and nothing in between says why', () => {
    const refused = (...steps: readonly BillShareStep[]) => model(invented({ statusText: 'respinsa', events: [...steps, step('CD', 'rejected', '2026-09-20')] }))
    const [ADOPTED, REJECTED] = [step('SE', 'adopted', '2025-09-09'), step('SE', 'rejected', '2026-03-08')]
    expect(refused(ADOPTED, REJECTED)).toBeNull()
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
    const read = vi.spyOn(api, 'fetchParliamentBillShare').mockResolvedValueOnce(bill('respinsApoiAdoptat')).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('no answer'))
    const load = () => loadBillShare({ params: { billId: '22312' }, locale: 'ro', signal: new AbortController().signal })
    expect((await load())?.status).toBe('A devenit lege')
    expect(read).toHaveBeenLastCalledWith('22312', expect.any(AbortSignal))
    expect(await load()).toBeNull()
    await expect(load()).rejects.toThrow('no answer')
    read.mockRestore()
  })
})
