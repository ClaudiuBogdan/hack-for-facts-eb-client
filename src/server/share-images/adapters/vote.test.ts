import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { parliamentVoteShareSchema, type ParliamentVoteShare } from '@/features/parliament/api/graphql/parliament-share-queries'
import * as api from '@/features/parliament/api/parliament-share-api'
import { loadVoteShare, voteShareModel } from './vote'

/** Real votes, read once from the API (`parliamentVoteShare`): their counts stand only beside their own bills. */
const READS = JSON.parse(readFileSync('src/server/share-images/templates/vote-reads.fixture.json', 'utf8')) as Record<string, unknown>
const vote = (id: string): ParliamentVoteShare => parliamentVoteShareSchema.parse(READS[id])
const model = (of: ParliamentVoteShare, locale: 'ro' | 'en' = 'ro') => voteShareModel({ vote: of, locale })
const counts = (of: ReturnType<typeof model>) => of?.parts.map(({ count, label }) => `${count} ${label}`)

type Link = NonNullable<ParliamentVoteShare['voteLinks']>[number]
type Step = NonNullable<NonNullable<Link['bill']>['events']>[number]
const DAY = '2026-03-10'
const step = (stepKind: string, changes: Partial<Step> = {}): Step => ({ eventDate: DAY, chamberCode: 'CD', stepKind, description: null, voteIdv: null, links: [], ...changes })
/** An invented vote on an invented bill: `pro` and `against` of the Chamber's 331 seats. */
function invented({ pro = 200, against = 30, title = 'Proiect de Lege privind protecția exemplelor', role = 'final_adoption', steps = [step('adopted')], ...changes }: {
  readonly pro?: number | null
  readonly against?: number | null
  readonly title?: string
  readonly role?: string
  readonly steps?: readonly Step[]
} & Partial<ParliamentVoteShare> = {}): ParliamentVoteShare {
  return {
    voteKey: 'cdep:1', chamber: 'camera_deputatilor', voteDate: DAY, voteSubject: null, outcome: (pro ?? 0) > (against ?? 0) ? 'adoptat' : 'respins', tally: { pentru: pro, impotriva: against, abtinere: 0, nuAVotat: 0 },
    voteLinks: [{ billKey: '1', role, resolutionStatus: 'linked', bill: { title, lawCharacter: null, dossierBillKeys: ['1'], canonicalBillKey: null, events: [...steps] } }],
    ...changes,
  }
}

describe('voteShareModel: what was voted on, and the count', () => {
  it('says the chamber, the day, the subject of the bill and how the hall voted', () => {
    expect(model(vote('adoptat'))).toEqual({
      source: 'cdep.ro',
      who: 'Vot final în Camera Deputaților, 26 noiembrie 2025',
      shortWho: 'Vot final în Camera Deputaților, 26 nov. 2025',
      subjects: expect.arrayContaining([expect.stringMatching(/^Aprobarea OUG\s43\/2024/u)]),
      outcome: 'Adoptat',
      parts: [
        { id: 'for', count: 209, label: 'pentru' },
        { id: 'abstained', count: 84, label: 'abțineri' },
        { id: 'absent', count: 1, label: 'fără vot' },
        { id: 'against', count: 0, label: 'împotrivă' },
      ],
    })
    expect(model(vote('respinsPrinRaport'), 'en')).toMatchObject({ source: 'senat.ro', who: 'Final vote, Senate, 24 November 2025' })
    expect(counts(model(vote('respinsPrinRaport'), 'en'))).toEqual(['84 for', '19 abstained', '5 against'])
  })

  it('states an outcome only where the page does: a motion below a simple majority, or one the chamber\'s own record calls adopted', () => {
    expect(model(vote('respinsLaVot'))?.outcome).toBe('Respins')
    expect(counts(model(vote('respinsLaVot')))).toEqual(['45 pentru', '1 abținere', '72 împotrivă'])
    expect(model(vote('respinsLaVot'), 'en')?.outcome).toBe('Rejected')
    expect(model(vote('respinsPrinRaport'))?.outcome).toBe('Adoptat')
    expect(model(vote('respinsPrinRaport'), 'en')?.outcome).toBe('Adopted')
    // Without a step of its own the count speaks, however large.
    expect(model(invented({ steps: [] }))).toMatchObject({ outcome: null })
  })

  it('names both sites where only the other chamber\'s record says what the vote decided, and only beside that word', () => {
    const own = step('adopted', { chamberCode: 'SE', sourceBillKey: 'senat:1-2026' })
    const other = step('adopted', { chamberCode: 'SE', sourceBillKey: '1' })
    const senate = (changes: Parameters<typeof invented>[0]) => model(parliamentVoteShareSchema.parse(invented({ voteKey: 'senat:1', chamber: 'senat', pro: 80, against: 20, ...changes })))
    expect(senate({ steps: [own, other] })).toMatchObject({ outcome: 'Adoptat', source: 'senat.ro' })
    expect(senate({ steps: [own, other] })).not.toHaveProperty('otherSource')
    expect(senate({ steps: [other] })).toMatchObject({ outcome: 'Adoptat', source: 'senat.ro', otherSource: 'cdep.ro' })
    expect(model(invented({ steps: [step('adopted', { sourceBillKey: 'senat:1-2026' })] }))).toMatchObject({ outcome: 'Adoptat', source: 'cdep.ro', otherSource: 'senat.ro' })
    // The count alone is the chamber's own.
    const rejects = senate({ title: 'Proiect de Lege pentru respingerea Ordonanţei de urgenţă a Guvernului nr.1/2026', steps: [{ ...other, description: 'proiectul de lege pentru respingerea ordonantei adoptat de Senat' }] })
    expect(rejects).toMatchObject({ outcome: null, source: 'senat.ro' })
    expect(rejects).not.toHaveProperty('otherSource')
  })

  it('says no outcome over the filed title where the record prints another one that the card cannot show', () => {
    const [title, chamber] = ['Propunere legislativă pentru abrogarea art. 5 din Legea nr.1/2020 privind exemplele', 'adoptat de Camera Deputatilor']
    const adopted = (...descriptions: readonly string[]) => model(invented({ title, steps: descriptions.map((description) => step('adopted', { description })) }))
    const filed = /^Abrogarea art\.\u00a05 din Legea\u00a01\/2020/u
    // Cut off by the source, or whole and yet no subject of a card.
    for (const other of ['cu titlul: "Propunere legislativă privind stabilirea unor măsuri referitoare la exemplele..." forma adoptată', 'titlu: PL privind registrul exemplelor', 'titlu: PL pentru modificarea unor acte normative'])
      expect(adopted(`${chamber} ${other}`), other).toMatchObject({ subjects: expect.arrayContaining([expect.stringMatching(filed)]), outcome: null, source: 'cdep.ro' })
    // The filed one, cut off; no title at all; the one the card shows; and where one record prints it, whatever the other does.
    expect(adopted(`${chamber} cu titlul: "Propunere legislativă pentru abrogarea art.5 din Legea nr.1/2020..."`)).toMatchObject({ outcome: 'Adoptat' })
    expect(adopted(chamber)).toMatchObject({ outcome: 'Adoptat' })
    expect(adopted(`${chamber} titlu: PL pentru modificarea Legii nr.1/2020`)).toMatchObject({ subjects: ['Modificarea Legii\u00a01/2020'], outcome: 'Adoptat' })
    expect(adopted(`${chamber} cu titlul: "Lege privind stabilirea unor..."`, `${chamber} titlu: PL pentru modificarea Legii nr.1/2020`)).toMatchObject({ outcome: 'Adoptat' })
    // What was adopted of an ordinance has a rule of its own: its approval may go on to other acts.
    const approval = 'pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.1/2026'
    const approved = invented({ title: `Proiect de Lege ${approval} privind exemplele`, steps: [step('adopted', { description: `${chamber} titlu: PL ${approval}, precum şi pentru modificarea Legii nr.1/2020` })] })
    expect(model(approved)).toMatchObject({ outcome: 'Adoptat' })
  })

  it('says of a motion to reject that its votes are for the rejection', () => {
    const rejection = invented({ role: 'final_rejection', voteSubject: 'Vot final respingere', steps: [step('rejected')] })
    expect(model(rejection)?.outcome).toBeNull()
    expect(counts(model(rejection))).toEqual(['200 pentru respingere', '30 împotrivă'])
    expect(counts(model(rejection, 'en'))).toEqual(['200 for rejecting it', '30 against'])
  })

  it('is about the text that was adopted, which may have been filed under another title', () => {
    const [title, as] = ['Propunere legislativă pentru abrogarea art. 5 din Legea nr.1/2020', 'adoptat de Camera Deputatilor titlu: PL pentru modificarea Legii nr.1/2020 rezultat vot pentru=200, contra=30']
    const subject = (changes: Parameters<typeof invented>[0]) => model(invented({ title, ...changes }))?.subjects[0]?.replace(/\u00a0/gu, ' ')
    expect(subject({ steps: [step('adopted', { description: as })] })).toBe('Modificarea Legii 1/2020')
    // A vote to reject is on the bill as it was filed, and the other chamber's title is another text.
    expect(subject({ pro: 200, role: 'final_rejection', steps: [step('rejected', { description: as.replace('adoptat', 'respins') })] })).toBe('Abrogarea art. 5 din Legea 1/2020')
    expect(subject({ steps: [step('adopted'), step('adopted', { chamberCode: 'SE', description: as })] })).toBe('Abrogarea art. 5 din Legea 1/2020')
  })

  it('takes the title of the record the page shows, where both chambers keep one', () => {
    const link = (billKey: string, title: string): Link => ({ billKey, role: 'final_adoption', resolutionStatus: 'linked', bill: { title, lawCharacter: null, dossierBillKeys: ['7', 'senat:7-2026'], canonicalBillKey: '7', events: [step('adopted')] } })
    const both = [link('senat:7-2026', 'Proiect de Lege privind finanțarea exemplelor vechi'), link('7', 'Proiect de Lege privind finanțarea exemplelor')]
    expect(model(invented({ voteLinks: both }))?.subjects).toEqual(['Finanțarea exemplelor'])
  })
})

describe('voteShareModel: an ordinance', () => {
  const title = 'Proiect de Lege pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.1/2026 privind exemplele'
  const adopted = (description: string | null) => invented({ title, steps: [step('adopted', { description })] })

  it('is approved where the Chamber\'s record of the vote is silent and its committees asked for it shortly before', () => {
    const report = (day: string, description: string) => step('report_received', { eventDate: day, description })
    const silent = (...more: readonly Step[]) => model(invented({ title, steps: [step('adopted', { description: 'adoptat de Camera Deputatilor' }), ...more] }))?.subjects[0] ?? null
    const FAVOURABLE = report('2026-02-20', 'primire raport favorabil aprobarii Ordonantei de urgenta de la: Comisia exemplelor')
    expect(silent(FAVOURABLE)).toBe('Aprobarea OUG\u00a01/2026 privind exemplele')
    expect(silent()).toBeNull()
    expect(silent(report('2025-02-20', FAVOURABLE.description!))).toBeNull()
    expect(silent(FAVOURABLE, report('2026-01-10', 'primire raport de respingere a Ordonantei de urgenta'))).toBeNull()
    // The other chamber's text rejected it, or one of its two records says so.
    const senate = (text: string) => step('adopted', { eventDate: '2025-11-10', chamberCode: 'SE', description: `proiectul de lege pentru ${text} ordonantei adoptat de Senat` })
    expect(silent(FAVOURABLE, senate('respingerea'))).toBeNull()
    expect(silent(FAVOURABLE, senate('respingerea'), senate('aprobarea'))).toBeNull()
    expect(silent(FAVOURABLE, senate('aprobarea'))).toBe('Aprobarea OUG\u00a01/2026 privind exemplele')
    // Not without a record of the vote, nor for a title that rejects the ordinance, nor in the Senate.
    expect(model(invented({ title, steps: [FAVOURABLE] }))).toBeNull()
    expect(model(invented({ title: title.replace('aprobarea', 'respingerea'), steps: [step('adopted'), FAVOURABLE] }))).toBeNull()
    expect(model(invented({ title, chamber: 'senat', pro: 90, steps: [step('adopted', { chamberCode: 'SE' }), step('report_received', { ...FAVOURABLE, chamberCode: null })] }))).toBeNull()
  })

  it('has no „Adoptat" beside „Respingerea", nor where only the committees say what was adopted: the count alone', () => {
    const outcome = (description: string, of = title) => model(invented({ title: of, steps: [step('adopted', { description }), step('report_received', { eventDate: '2026-02-20', description: 'primire raport favorabil aprobarii Ordonantei de urgenta' })] }))
    expect(outcome('proiectul de lege pentru aprobarea ordonantei de urgenta adoptat de Camera Deputatilor')).toMatchObject({ outcome: 'Adoptat' })
    const rejecting = title.replace('aprobarea', 'respingerea')
    for (const of of [title, rejecting]) {
      const card = outcome('proiectul de lege pentru respingerea ordonantei de urgenta adoptat de Camera Deputatilor', of)
      expect(card).toMatchObject({ outcome: null })
      expect(card?.subjects[0]).toMatch(/^Respingerea/u)
      expect(counts(card)).toEqual(['200 pentru', '30 împotrivă'])
    }
    expect(outcome('adoptat de Camera Deputatilor')).toMatchObject({ outcome: null, subjects: [expect.stringMatching(/^Aprobarea/u)] })
  })

  it('is approved or rejected by the text voted on, whatever the title says', () => {
    expect(model(adopted('proiectul de lege pentru aprobarea ordonantei de urgenta adoptat de Camera Deputatilor'))?.subjects).toEqual(['Aprobarea OUG\u00a01/2026 privind exemplele'])
    expect(model(adopted('proiectul de lege pentru respingerea ordonantei de urgenta adoptat de Camera Deputatilor'))?.subjects).toEqual(['Respingerea OUG\u00a01/2026 privind exemplele'])
    expect(model(adopted('adoptat de Camera Deputatilor cu titlul: „Lege privind respingerea Ordonanţei de urgenţă a Guvernului nr.1/2026"'))?.subjects[0]).toMatch(/^Respingerea/u)
  })

  it('has no card where the record does not say which, or says both', () => {
    expect(model(adopted('adoptat de Camera Deputatilor'))).toBeNull()
    expect(model(adopted('legea pentru aprobarea ordonantei, cu titlul: Lege pentru respingerea Ordonanţei'))).toBeNull()
    // 277 to 2, on a text that by then rejected the ordinance, with no step of its own.
    expect(model(vote('ordonantaRespinsa'))).toBeNull()
  })

  it('keeps its title in a vote to reject the bill', () => {
    const rejected = (description: string) => model(invented({ title, role: 'final_rejection', steps: [step('rejected', { description })] }))
    expect(rejected('respins de Camera Deputatilor')?.subjects[0]).toMatch(/^Aprobarea/u)
    expect(rejected('legea pentru respingerea ordonantei este respinsa')).toBeNull()
  })
})

describe('voteShareModel: the section\'s card where the count alone would mislead', () => {
  it('has no card for a vote that is not the final one on exactly one bill', () => {
    expect(model(vote('amendament'))).toBeNull()
    expect(model(vote('douaProiecte'))).toBeNull()
    expect(model(invented({ voteLinks: [] }))).toBeNull()
    expect(model(invented({ voteLinks: null }))).toBeNull()
    expect(model(invented({ voteLinks: invented().voteLinks!.map((link) => ({ ...link, resolutionStatus: 'ambiguous' })) }))).toBeNull()
  })

  it('has none where the chamber\'s record of the bill, or the vote\'s own subject, says another thing than the count', () => {
    // 59 to 1, and recorded as rejected: such a law needs more than half of all seats.
    expect(model(vote('faraMajoritate'))).toBeNull()
    expect(model(vote('legePentruRespingere'))).toBeNull()
    expect(model(invented({ voteSubject: 'Vot final respingere' }))).toBeNull()
    expect(model(invented({ steps: [step('rejected')] }))).toBeNull()
    expect(model(invented({ steps: [step('adopted'), step('rejected')] }))).toBeNull()
  })

  it('counts as its record a step that names it, on whatever day, and none of the other chamber', () => {
    const few = { pro: 100, against: 20 }
    expect(model(invented({ ...few, steps: [] }))).toBeNull()
    expect(model(invented({ ...few, steps: [step('adopted')] }))).not.toBeNull()
    expect(model(invented({ ...few, steps: [step('adopted', { chamberCode: 'SE' })] }))).toBeNull()
    expect(model(invented({ ...few, steps: [step('adopted', { eventDate: '2026-03-11' })] }))).toBeNull()
    expect(model(invented({ ...few, steps: [step('adopted', { eventDate: '2026-03-11', links: [{ targetKey: 'cdep:1' }] })] }))).not.toBeNull()
    expect(model(invented({ ...few, steps: [step('adopted', { eventDate: '2026-03-11', voteIdv: 1 })] }))).not.toBeNull()
  })

  it('has none where the chamber printed another count into its step', () => {
    const printed = (description: string) => model(invented({ steps: [step('adopted', { description })] })) !== null
    expect(printed('adoptat de Camera Deputatilor rezultat vot pentru=200, contra=30, abtineri=0')).toBe(true)
    expect(printed('adoptat de Senat pentru= 200 contra=30 abțineri=0')).toBe(true)
    expect(printed('adoptat de Camera Deputatilor rezultat vot pentru=201, contra=30, abtineri=0')).toBe(false)
    expect(printed('adoptat de Camera Deputatilor rezultat vot pentru=200, contra=31, abtineri=0')).toBe(false)
  })

  it('has none for a count nobody recorded a result of, unless more than half of all seats are for', () => {
    // 40 to 37 in a Senate of 134 seats.
    expect(model(vote('subJumatate'))).toBeNull()
    // 205 and 176 of the 331 deputies.
    expect(model(vote('faraRezultat'))?.parts[0]?.count).toBe(205)
    expect(model(vote('multeAbtineri'))?.parts[0]?.count).toBe(176)
    const least = (chamber: 'camera_deputatilor' | 'senat', voteDate: string) =>
      Array.from({ length: 420 }, (_, pro) => pro + 1).find((pro) => model(invented({ pro, against: 0, steps: [], chamber, voteDate })) !== null) ?? null
    // The first count above half of the seats of each legislature: 331 and 134, 330 and 136, 329 and 136, 412 and 176, 334 and 137, 332 and 137.
    const legislatures = [['2026-01-15', 166, 68], ['2024-12-19', 166, 69], ['2020-12-20', 165, 69], ['2016-12-20', 207, 89], ['2012-12-18', 168, 69], ['2008-12-14', 167, 69]] as const
    for (const [day, deputies, senators] of legislatures) expect([day, least('camera_deputatilor', day), least('senat', day)]).toEqual([day, deputies, senators])
    expect(least('senat', '2004-12-12')).toBeNull()
  })

  it('has none for a change of the Constitution without the chamber\'s record, which needs two thirds', () => {
    const title = 'Propunere legislativă de revizuire a Constituţiei României'
    expect(model(invented({ title, pro: 300, against: 0, steps: [] }))).toBeNull()
    expect(model(invented({ title, pro: 300, against: 0 }))?.subjects).toEqual(['Revizuirea Constituției României'])
    const link = invented({ steps: [] }).voteLinks![0]!
    expect(model(invented({ pro: 300, against: 0, voteLinks: [{ ...link, bill: { ...link.bill!, lawCharacter: 'constitutional' } }] }))).toBeNull()
  })

  it('has none for a tie, an empty or a missing count, or without a day or a chamber', () => {
    const tally = (pro: number | null, against: number | null) => model(invented({ pro, against }))
    expect([tally(9, 9), tally(0, 0), tally(null, 4), tally(4, null)]).toEqual([null, null, null, null])
    expect(model(invented({ voteDate: null }))).toBeNull()
    expect(model(invented({ chamber: 'comun' }))).toBeNull()
  })
})

describe('loadVoteShare', () => {
  it('reads one vote, by the key the page\'s address stands for, and fails with a failed read', async () => {
    const read = vi.spyOn(api, 'fetchParliamentVoteShare')
    const load = (chamber: 'camera' | 'senat', voteId: string) => loadVoteShare({ params: { chamber, voteId }, locale: 'ro', signal: new AbortController().signal })
    read.mockResolvedValueOnce(vote('adoptat')).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('no answer'))
    expect((await load('camera', 'cdep:35923'))?.parts[0]?.count).toBe(209)
    expect(read).toHaveBeenLastCalledWith('cdep:35923', expect.any(AbortSignal))
    expect(await load('camera', 'cdep:1')).toBeNull()
    await expect(load('camera', 'cdep:2')).rejects.toThrow('no answer')
    // A vote of the other chamber than the address says is not that page's.
    read.mockResolvedValueOnce(vote('adoptat'))
    expect(await load('senat', 'cdep:35923')).toBeNull()
    read.mockRestore()
  })
})
