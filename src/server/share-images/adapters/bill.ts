// The bill image's data adapter: what the bill's page shows of its subject and of its way through the two chambers. No initiator, no
// speaker and no group. Its status is the source's own word; where a chamber's last decision speaks against it, the section's card is given.
import type { ShareImageLocale } from '../types'
import { fetchParliamentBillShare } from '@/features/parliament/api/parliament-share-api'
import type { ParliamentBillShare } from '@/features/parliament/api/graphql/parliament-share-queries'
import { foldText } from '@/features/parliament/lib/text-fold'
import type { BillShareModel, BillStep } from '../templates/bill'
import { decisionsOf, handedToSenate, titleStance, wasAdoptedOtherwise, wasChallenged, wasReported, wentOtherwise, type ChamberCode, type Decision, type Stance } from './bill-steps'
import { billSubjects } from './bill-subject'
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
    decided: { adopted: 'adoptat', rejected: 'respins', tacit: 'tacit' },
    otherForm: 'adoptat altfel', tacitOtherForm: 'adoptat altfel, tacit',
    lastStep: (day: string) => `ultima mișcare: ${day}`,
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
    decided: { adopted: 'adopted', rejected: 'rejected', tacit: 'tacitly' },
    otherForm: 'differently', tacitOtherForm: 'differently, tacitly',
    lastStep: (day: string) => `latest step: ${day}`,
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

/** The day of the last step when that was more than twelve months ago: such a bill is where it was, and nothing is news of it. */
function stillSince(bill: ParliamentBillShare, now: Date): string | null {
  const today = now.toISOString().slice(0, 10)
  const last = [...(bill.events ?? []).map(({ eventDate }) => eventDate), statusDay(bill.statusText)].reduce<string>((latest, day) => (day && day <= today && day > latest ? day : latest), '')
  return last && last < `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` ? last : null
}

/** A decision, or of a new law only that the chamber adopted it: the source writes the last step days after the law's number. */
type Decided = Omit<Decision, 'day'> & { readonly day: string | null }
type Story = {
  /** What the first chamber decided before the second one did, and what the second decided last. */
  readonly before: Decision | null
  readonly last: Decided | null
  /** For a bill on an ordinance: what its text says of it now; the first chamber may have adopted another text. */
  readonly stance?: Stance
  readonly otherForm: boolean
}

/** Whether a bill that became law went to its second chamber after the first one decided, and no step of that chamber says how it decided: it adopted it. */
function becameLawAfter(bill: ParliamentBillShare, day: string, second: ChamberCode): boolean {
  const steps = bill.events ?? []
  return statusOf(bill) === 'law' && !wasChallenged(steps) && !steps.some(({ chamberCode, stepKind }) => chamberCode === second && (stepKind === 'adopted' || stepKind === 'rejected'))
    && receivedBy(bill, second).some(({ eventDate }) => eventDate && eventDate >= day)
}

/**
 * What the two chambers decided, in the order it happened; null when the steps contradict one another, run backwards, or do not say whether
 * the text approves or rejects the ordinance it is about.
 */
function storyOf(bill: ParliamentBillShare, title: string, first: ChamberCode, second: ChamberCode): Story | null {
  const [ofFirst, ofSecond] = [decisionsOf(bill.events ?? [], first), decisionsOf(bill.events ?? [], second)]
  if (ofFirst === 'unclear' || ofSecond === 'unclear') return null
  const decisive = ofSecond[ofSecond.length - 1] ?? null
  // A law that came back is decided on again: the first chamber's word is the one the second had before it.
  const before = [...ofFirst].reverse().find(({ day }) => !decisive || day <= decisive.day) ?? null
  if ((before && wentOtherwise(bill.events ?? [], first, before)) || (decisive && wentOtherwise(bill.events ?? [], second, decisive))) return null
  const last: Decided | null = decisive ?? (before && becameLawAfter(bill, before.day, second) ? { kind: 'adopted', day: null, stance: null, tacit: false } : null)
  const titled = titleStance(title)
  if (!titled) return { before, last, otherForm: false }
  const lastDay = (bill.events ?? []).reduce((latest, { eventDate }) => (eventDate && eventDate > latest ? eventDate : latest), '')
  // By the passing of the term the text stays as it came: from the title, or from the first chamber. Silent steps leave the word to the committees.
  const said = (decision: Decided | null, chamber: ChamberCode, asItCame: Stance | null): Stance | null => {
    if (decision?.kind !== 'adopted') return null
    if (decision.stance === 'as it came') return asItCame
    return decision.stance ?? (chamber === 'CD' && asItCame === 'approves' && titled === 'approves' && wasReported(bill.events ?? [], decision.day ?? lastDay) ? 'approves' : null)
  }
  const ofBefore = said(before, first, titled)
  const standing = last ?? before
  if (standing?.kind !== 'adopted') return ofBefore === null || ofBefore === titled ? { before, last, stance: titled, otherForm: false } : null
  const stance = last ? said(last, second, ofBefore ?? (before ? null : titled)) : ofBefore
  if (!stance || (last && wasAdoptedOtherwise(bill.events ?? [], last.day ?? lastDay, stance))) return null
  const adoptedBefore = last !== null && before?.kind === 'adopted'
  if (adoptedBefore && ofBefore === null && stance !== titled) return null
  return { before, last, stance, otherForm: adoptedBefore && ofBefore !== null && ofBefore !== stance }
}

/** The one chamber that decides last; null for a bill both chambers decide on together, which has no such way. */
function decidingChamber(name: string | null | undefined): ChamberCode | null {
  const text = foldText(name ?? '')
  const [camera, senat] = [text.includes('camera'), text.includes('senat')]
  return camera === senat ? null : camera ? 'CD' : 'SE'
}

/** The bill card's model: its subject, where it is or how it ended, and its way. Null: the section's card. */
export function billShareModel({ bill, locale, now = new Date() }: { readonly bill: ParliamentBillShare; readonly locale: ShareImageLocale; readonly now?: Date }): BillShareModel | null {
  const text = TEXT[locale]
  const title = bill.title?.trim()
  const status = statusOf(bill)
  const second = decidingChamber(bill.decisionChamber)
  if (!title || !status || !second) return null
  const first: ChamberCode = second === 'CD' ? 'SE' : 'CD'
  const story = storyOf(bill, title, first, second)
  const subjects = story && billSubjects(title, story.stance)
  if (!story || !subjects || subjects.length === 0) return null
  const { before, last, otherForm } = story

  const step = (chamber: ChamberCode, state: BillStep['state'], words: string | null): BillStep => ({ name: text.chambers[chamber].name, state, words })
  /** A chamber that decided: in what month, and whether by a vote or by letting its term pass. */
  const decided = (chamber: ChamberCode, { kind, day, tacit }: Decided) =>
    step(chamber, kind === 'rejected' ? 'refused' : 'done', [text.decided[tacit ? 'tacit' : kind], ...(day ? [monthOf(day, locale)] : [])].join(', '))
  const law = (state: BillStep['state'], words: string): BillStep => ({ name: text.law, state, words })
  const plx = bill.plxNumber && bill.plxYear ? `PL-x ${bill.plxNumber}/${bill.plxYear}` : bill.senateNumber && bill.senateYear ? `${bill.senateNumber}/${bill.senateYear}` : null
  const kind = foldText(title).startsWith('propunere') ? text.proposal : text.bill
  const card = (words: string, line: string | null, path: readonly BillStep[]): BillShareModel => ({ source: 'cdep.ro, senat.ro', who: plx ? `${kind}, ${plx}` : kind, subjects, status: words, line, path })

  if (status === 'law' || status === 'promulgation') {
    // Only a way the steps tell whole, and in the order it happened.
    if (!before || last?.kind !== 'adopted') return null
    const chambers = [otherForm ? step(first, 'done', before.tacit ? text.tacitOtherForm : text.otherForm) : decided(first, before), decided(second, last)]
    if (status === 'promulgation') return wasChallenged(bill.events ?? [], last.day ?? '') ? null : card(text.status.promulgation, null, [...chambers, law('here', text.notYet)])
    if ((last.day ?? before.day).slice(0, 4) > String(bill.finalLawYear)) return null
    const number = `${bill.finalLawNumber}/${bill.finalLawYear}`
    return card(text.status.law, text.lawNumber(number), [...chambers, law('done', number)])
  }
  if (status === 'refused' || status === 'refusedForGood') {
    return before && last?.kind === 'rejected' ? card(text.status[status], null, [decided(first, before), decided(second, last), law('ahead', text.no)]) : null
  }
  // In progress, or ended on its way: with the first chamber until that one has decided. A law that came back has another way.
  if (last || wasChallenged(bill.events ?? [])) return null
  if (status === 'stopped') {
    // Ended in the Chamber, and taken up again in the Senate as another bill, of which this one's record says nothing: no more does the card.
    const handed = handedToSenate(bill.events ?? [])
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
  const here = step(at, 'here', isOver ? text.end[status] : since ? text.since(monthOf(since, locale)) : text.here)
  const path = before ? [decided(first, before), here] : [here, step(second, 'ahead', isOver ? null : text.next)]
  const day = statusDay(bill.statusText)
  return isOver
    ? card(text.status[status], null, [...path, law('ahead', text.no)])
    : card(text.chambers[at].at, still ? text.lastStep(dayOf(still, locale)) : text.waits[status](day && dayOf(day, locale)), [...path, law('ahead', text.notYet)])
}

export async function loadBillShare({ params, locale, signal }: {
  readonly params: { readonly billId: string }
  readonly locale: ShareImageLocale
  readonly signal: AbortSignal
}): Promise<BillShareModel | null> {
  const bill = await fetchParliamentBillShare(params.billId, signal)
  return bill && billShareModel({ bill, locale })
}
