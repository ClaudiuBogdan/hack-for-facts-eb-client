// The bill image's data adapter: what the bill's page shows of its subject and of its way through the two chambers. No initiator, no
// speaker and no group. Its status is the source's own word; where a chamber's last decision speaks against it, the section's card is given.
import type { ShareImageLocale } from '../types'
import { fetchParliamentBillShare } from '@/features/parliament/api/parliament-share-api'
import type { BillShareStep, ParliamentBillShare } from '@/features/parliament/api/graphql/parliament-share-queries'
import { foldText } from '@/features/parliament/lib/text-fold'
import type { BillShareModel, BillStep } from '../templates/bill'
import { titleStance, type Stance } from '@/features/parliament/lib/ordinance-stance'
import { adoptedTitle, cameBack, type ChamberCode, type Decision, decisionOf, handedToSenate, lastStance, lastTitled, printedTitles, wasReported } from './bill-steps'
import { billSubjects, saysTitle, subjectsAsAdopted } from './bill-subject'
import { SHORT_MONTHS } from './words'

const TEXT = {
  ro: {
    bill: 'Proiect de lege',
    proposal: 'Propunere legislativă',
    chambers: { CD: { name: 'Camera', at: 'La Camera Deputaților' }, SE: { name: 'Senat', at: 'La Senat' } },
    law: 'Lege',
    lawNumber: (number: string) => `Legea ${number}`,
    status: { law: 'A devenit lege', promulgation: 'La promulgare', refusedForGood: 'Respins definitiv', refused: 'Respins', withdrawn: 'Retras', sent: 'Trimis la Senat', shelved: 'Clasat' },
    end: { withdrawn: 'retras', shelved: 'clasat' },
    waits: { committee: () => 'în comisii', report: (day: string | null) => (day ? `raport depus, ${day}` : 'raport depus'), agenda: (day: string | null) => (day ? `pe ordinea de zi din ${day}` : 'pe ordinea de zi') },
    decided: { adopted: 'adoptat', rejected: 'respins', tacit: 'fără vot' },
    wanted: { approves: 'aprobare', rejects: 'respingere' },
    lastStep: 'ultima mișcare',
    /** Of a record read a while ago: the day it was read, before what it says. */
    asOf: (day: string, says?: string) => `la ${day}${says ? `: ${says}` : ''}`,
    hereOn: (day: string) => `aici la ${day}`,
    hereIn: (month: string) => `aici în ${month}`,
    since: (month: string) => `aici din ${month}`,
    until: (month: string) => `până în ${month}`,
    here: 'acum aici', next: 'urmează', notYet: 'încă nu', no: 'nu',
  },
  en: {
    bill: 'Bill',
    proposal: 'Bill',
    chambers: { CD: { name: 'Chamber', at: 'In the Chamber' }, SE: { name: 'Senate', at: 'In the Senate' } },
    law: 'Law',
    lawNumber: (number: string) => `Law ${number}`,
    status: { law: 'Became law', promulgation: 'Awaiting promulgation', refusedForGood: 'Rejected for good', refused: 'Rejected', withdrawn: 'Withdrawn', sent: 'Sent to the Senate', shelved: 'Shelved' },
    end: { withdrawn: 'withdrawn', shelved: 'shelved' },
    waits: { committee: () => 'in committee', report: (day: string | null) => (day ? `report filed, ${day}` : 'report filed'), agenda: (day: string | null) => (day ? `on the agenda of ${day}` : 'on the agenda') },
    decided: { adopted: 'adopted', rejected: 'rejected', tacit: 'no vote' },
    wanted: { approves: 'approval', rejects: 'rejection' },
    lastStep: 'latest step',
    asOf: (day: string, says?: string) => `as of ${day}${says ? `: ${says}` : ''}`,
    hereOn: (day: string) => `here on ${day}`,
    hereIn: (month: string) => `here in ${month}`,
    since: (month: string) => `since ${month}`,
    until: (month: string) => `until ${month}`,
    here: 'now here', next: 'next', notYet: 'not yet', no: 'no',
  },
} as const

/** The steps by which a chamber received the bill. */
const receivedBy = (bill: ParliamentBillShare, chamber: ChamberCode) =>
  (bill.events ?? []).filter(({ chamberCode, stepKind }) => chamberCode === chamber && (stepKind === 'registered' || stepKind === 'bureau_presentation'))

type Status = 'law' | 'promulgation' | 'refusedForGood' | 'refused' | 'withdrawn' | 'stopped' | 'shelved' | 'committee' | 'report' | 'agenda'
/** The source's status in one of the words the card has; its site writes „respinsadefinitiv 05.02.2024" and „raportdepus 12.11.2026". */
const STATUS: readonly (readonly [RegExp, Status])[] = [
  [/^respins\s*a?\s*definitiv|^respins de ambele camere/u, 'refusedForGood'],
  [/^respinsa?$/u, 'refused'],
  [/^retras/u, 'withdrawn'],
  [/^procedura legislativa incetata/u, 'stopped'],
  [/^clasat/u, 'shelved'],
  [/^la promulgare/u, 'promulgation'],
  [/^(?:retrimisa?\s*)?la comisii|^retrimis/u, 'committee'],
  [/^raport/u, 'report'],
  [/^pe ordinea de zi/u, 'agenda'],
]
function statusOf(bill: ParliamentBillShare): Status | null {
  if (bill.finalLawNumber && bill.finalLawYear) return 'law'
  const text = foldText(bill.statusText ?? '').trim()
  return STATUS.find(([pattern]) => pattern.test(text))?.[1] ?? null
}

/** The „2021-10-25" of the „25.10.2021" at the end of a status. */
function statusDay(statusText: string | null | undefined): string | null {
  const match = statusText?.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\s*$/u)
  return match ? `${match[3]}-${match[2]!.padStart(2, '0')}-${match[1]!.padStart(2, '0')}` : null
}
const monthOf = (day: string, locale: ShareImageLocale) => `${SHORT_MONTHS[locale][Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`
const dayOf = (day: string, locale: ShareImageLocale) => `${Number(day.slice(8, 10))} ${monthOf(day, locale)}`

/** The day the record was read at the source, when that was more than thirty days ago: what a bill on its way is, it is as of that day. */
function readOn({ sourceUpdatedAt }: ParliamentBillShare, now: Date): string | null {
  const day = sourceUpdatedAt?.slice(0, 10)
  return day && Date.parse(now.toISOString().slice(0, 10)) - Date.parse(day) > 30 * 86_400_000 ? day : null
}

/** Whether a final vote on the bill is later than its newest step. The votes are read daily, a bill's record now and then: what it says is no longer so, unless it has the law's number. */
function votedSince({ events, voteLinks }: ParliamentBillShare): boolean {
  const last = (events ?? []).reduce((latest, { eventDate }) => (eventDate && eventDate > latest ? eventDate : latest), '')
  return (voteLinks ?? []).some(({ role, vote }) => (role === 'final_adoption' || role === 'final_rejection') && (vote?.voteDate ?? '').slice(0, 10) > last)
}

/** The day of the last step when that was more than twelve months ago: such a bill is where it was, and nothing is news of it. */
function stillSince(bill: ParliamentBillShare, now: Date): string | null {
  const today = now.toISOString().slice(0, 10)
  const last = [...(bill.events ?? []).map(({ eventDate }) => eventDate), statusDay(bill.statusText)].reduce<string>((latest, day) => (day && day <= today && day > latest ? day : latest), '')
  return last && last < `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` ? last : null
}

/** One chamber's decision, and for an ordinance what the text it adopted says of it, where the steps tell. */
type Told = Decision & { readonly chamber: ChamberCode; readonly says: Stance | null }
type Story = {
  readonly before: Told | null
  readonly last: Told | null
  /** For a bill on an ordinance: what its text says of it now; the first chamber may have adopted another text. */
  readonly stance?: Stance
}

/** Whether a bill that became law went to its second chamber after the first one decided, and no step of that chamber says how it decided: it adopted it. */
function becameLawAfter(bill: ParliamentBillShare, day: string, second: ChamberCode): boolean {
  return statusOf(bill) === 'law' && !(bill.events ?? []).some(({ chamberCode, stepKind }) => chamberCode === second && (stepKind === 'adopted' || stepKind === 'rejected'))
    && receivedBy(bill, second).some(({ eventDate }) => eventDate && eventDate >= day)
}

/**
 * What the two chambers decided, in the order it happened; null when the steps contradict one another, or do not say whether the text approves or
 * rejects the ordinance it is about.
 */
function storyOf(bill: ParliamentBillShare, title: string, first: ChamberCode, second: ChamberCode): Story | null {
  const steps = bill.events ?? []
  const [ofFirst, ofSecond] = [decisionOf(steps, first), decisionOf(steps, second)]
  if (ofFirst === 'unclear' || ofSecond === 'unclear' || (ofFirst && ofSecond && ofFirst.day! > ofSecond.day!)) return null
  // The source writes the last step days after the law's number: until then all it says is that the chamber adopted it.
  const adopted: Decision = { kind: 'adopted', day: null, stance: null, tacit: false }
  const decisive = ofSecond ?? (ofFirst?.day && becameLawAfter(bill, ofFirst.day, second) ? adopted : null)
  const titled = titleStance(title)
  if (!titled) return { before: ofFirst && { ...ofFirst, chamber: first, says: null }, last: decisive && { ...decisive, chamber: second, says: null } }
  const lastDay = steps.reduce((latest, { eventDate }) => (eventDate && eventDate > latest ? eventDate : latest), '')
  // By the passing of the term the text stays as it came: from the title, or from the first chamber. Silent steps leave the word to the committees.
  const said = (decision: Decision | null, chamber: ChamberCode, asItCame: Stance | null): Stance | null => {
    if (decision?.kind !== 'adopted') return null
    if (decision.stance === 'as it came') return asItCame
    return decision.stance ?? (chamber === 'CD' && asItCame === 'approves' && titled === 'approves' && wasReported(steps, decision.day ?? lastDay) ? 'approves' : null)
  }
  const before = ofFirst && { ...ofFirst, chamber: first, says: said(ofFirst, first, titled) }
  const last = decisive && { ...decisive, chamber: second, says: said(decisive, second, before?.says ?? (before ? null : titled)) }
  const standing = last ?? before
  if (standing?.kind !== 'adopted') return !before?.says || before.says === titled ? { before, last, stance: titled } : null
  // What the first one adopted, where its steps do not say, was the bill as it was filed only if that became law.
  if (!standing.says || (last && before?.kind === 'adopted' && !before.says && standing.says !== titled)) return null
  return { before, last, stance: standing.says }
}

/** The one chamber that decides last; null for a bill both chambers decide on together, which has no such way. */
function decidingChamber(name: string | null | undefined): ChamberCode | null {
  const text = foldText(name ?? '')
  const [camera, senat] = [text.includes('camera'), text.includes('senat')]
  return camera === senat ? null : camera ? 'CD' : 'SE'
}

/** What a law is about: the title that was adopted, where the record prints one. None where the card can show neither that title nor its beginning. */
function lawSubjects(title: string, rows: readonly BillShareStep[]): readonly string[] {
  // The two chambers call the paper by two names: its own is that of the filed title.
  const paper = foldText(title).startsWith('propunere') ? 'Propunere legislativă' : 'Proiect de Lege'
  const named = (as: string) => as.replace(/^(?:proiect de lege|propunere legislativ[ăa])(?= privind )/iu, paper)
  const adopted = adoptedTitle(rows)
  const subjects = subjectsAsAdopted(title, adopted)
  const printed = printedTitles(rows)
  if (printed.length === 0 || printed.some((as) => saysTitle(subjects[0] ?? '', named(as.title)))) return subjects
  // „privind industria națională de apărare" begins with no word of a subject: it stands whole, as a filed one does.
  const whole = adopted ? billSubjects(named(adopted)) : []
  return whole[0]?.startsWith(`${paper} privind `) ? whole : []
}

/** The bill card's model: its subject, where it is or how it ended, and its way. Null: the section's card. */
export function billShareModel({ bill, locale, now = new Date() }: { readonly bill: ParliamentBillShare; readonly locale: ShareImageLocale; readonly now?: Date }): BillShareModel | null {
  const text = TEXT[locale]
  const title = bill.title?.trim()
  const status = statusOf(bill)
  const second = decidingChamber(bill.decisionChamber)
  if (!title || !status || !second || (status !== 'law' && votedSince(bill))) return null
  const first: ChamberCode = second === 'CD' ? 'SE' : 'CD'
  const steps = bill.events ?? []
  const back = cameBack(steps)
  const adopted = back && titleStance(title) ? lastStance(steps, second) : undefined
  const story = back ? { before: null, last: null, stance: adopted } : storyOf(bill, title, first, second)
  if (!story || story.stance === null) return null
  const { before, last, stance } = story
  // A law is what was adopted, which may have been filed under another title.
  const passed = status === 'law' || status === 'promulgation'
  const subjects = passed && !stance ? lawSubjects(title, lastTitled(steps)) : billSubjects(title, stance)
  if (subjects.length === 0) return null

  const step = (chamber: ChamberCode, state: BillStep['state'], words: string | null, short?: string): BillStep => ({ name: text.chambers[chamber].name, state, words, ...(short ? { short } : {}) })
  // Two chambers that adopted opposite texts on an ordinance: what each of them wanted.
  const apart = before?.says && last?.says && before.says !== last.says
  /** A chamber that decided: how and in what month, or that it let its term pass. */
  const decided = ({ chamber, kind, day, tacit, says }: Told) => {
    const when = day ? [monthOf(day, locale)] : []
    if (kind === 'rejected') return step(chamber, 'refused', [text.decided.rejected, ...when].join(', '))
    if (!apart || !says) return step(chamber, 'done', [text.decided[tacit ? 'tacit' : 'adopted'], ...when].join(', '))
    const wanted = text.wanted[says]
    return step(chamber, 'done', [wanted, ...(tacit ? [text.decided.tacit] : when)].join(', '), !tacit && day ? `${wanted}, ${day.slice(0, 4)}` : undefined)
  }
  const law = (state: BillStep['state'], words: string): BillStep => ({ name: text.law, state, words })
  const plx = bill.plxNumber && bill.plxYear ? `PL-x ${bill.plxNumber}/${bill.plxYear}` : bill.senateNumber && bill.senateYear ? `${bill.senateNumber}/${bill.senateYear}` : null
  const kind = foldText(title).startsWith('propunere') ? text.proposal : text.bill
  const card = (words: string, line: string | null, path: readonly BillStep[]): BillShareModel => ({ source: 'cdep.ro', otherSource: 'senat.ro', who: plx ? `${kind}, ${plx}` : kind, subjects, status: words, line, path })

  const old = readOn(bill, now)
  const refused = status === 'refused' || status === 'refusedForGood'
  const number = `${bill.finalLawNumber}/${bill.finalLawYear}`
  // Of a law that came back: how it ended, and that it went through both chambers. On its way nobody can say from its steps whose turn it is.
  const way = back ? [step(first, 'done', null), step(second, 'done', null)] : before && last && [decided(before), decided(last)]
  if (back && status !== 'law' && !refused) return null
  if (passed) {
    // Only a way the steps tell whole.
    if (!way || last?.kind === 'rejected') return null
    if (status === 'promulgation') return card(text.status.promulgation, old && text.asOf(dayOf(old, locale)), [...way, law('here', text.notYet)])
    if ((last?.day ?? before?.day ?? '').slice(0, 4) > String(bill.finalLawYear)) return null
    return card(text.status.law, text.lawNumber(number), [...way, law('done', number)])
  }
  if (refused) return way && (back || last?.kind === 'rejected') ? card(text.status[status], null, [...way, law('ahead', text.no)]) : null
  // In progress, or ended on its way: with the first chamber until that one has decided.
  if (last) return null
  if (status === 'stopped') {
    // Ended in the Chamber, and taken up again in the Senate as another bill, of which this one's record says nothing: no more does the card.
    const handed = handedToSenate(steps)
    if (before || first !== 'CD' || handed === undefined) return null
    const day = handed ?? statusDay(bill.statusText)
    return card(text.status.sent, day && dayOf(day, locale), [step('CD', 'left', day && text.until(monthOf(day, locale))), step('SE', 'sent', null), { name: text.law, state: 'ahead', words: null }])
  }
  const at = before ? second : first
  // The source's order of the chambers is sometimes wrong: the bill is where its own steps say it was received.
  const received = receivedBy(bill, at)
  if (received.length === 0 || (!before && receivedBy(bill, second).length > 0)) return null
  const isOver = status === 'withdrawn' || status === 'shelved'
  const still = isOver ? null : stillSince(bill, now)
  // Since the chamber received it, after the first one decided.
  const since = still && received.map(({ eventDate }) => eventDate ?? '').filter((day) => day && day >= (before?.day ?? '')).sort()[0]
  const here = isOver || since || !old
    ? step(at, 'here', isOver ? text.end[status] : since ? text.since(monthOf(since, locale)) : text.here)
    : step(at, 'here', text.hereOn(dayOf(old, locale)), text.hereIn(monthOf(old, locale)))
  const path = before ? [decided(before), here] : [here, step(second, 'ahead', isOver ? null : text.next)]
  const day = statusDay(bill.statusText)
  if (isOver) return card(text.status[status], null, [...path, law('ahead', text.no)])
  // One day a line: the record's own is before that of the report or of the agenda.
  const waits = still ? `${text.lastStep}${old ? '' : ':'} ${dayOf(still, locale)}` : text.waits[status](old ? null : day && dayOf(day, locale))
  return card(text.chambers[at].at, old ? text.asOf(dayOf(old, locale), waits) : waits, [...path, law('ahead', text.notYet)])
}

export async function loadBillShare({ params, locale, signal }: {
  readonly params: { readonly billId: string }
  readonly locale: ShareImageLocale
  readonly signal: AbortSignal
}): Promise<BillShareModel | null> {
  const bill = await fetchParliamentBillShare(params.billId, signal)
  return bill && billShareModel({ bill, locale })
}
