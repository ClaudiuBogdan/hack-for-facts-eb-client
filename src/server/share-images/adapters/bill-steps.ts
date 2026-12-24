// What the steps of a bill say, read the same way for its own card and for a vote on it. The rule behind both cards: where the steps, the title
// and the count do not tell one story, the section's card is given.
import { foldText } from '@/features/parliament/lib/text-fold'
import type { BillShareStep } from '@/features/parliament/api/graphql/parliament-share-queries'

export type ChamberCode = 'CD' | 'SE'
/** Whether a text approves an ordinance or rejects it. */
export type Stance = 'approves' | 'rejects'

const ORDINANCE = String.raw`\s+(?:unei\s+)?(?:ordonant|o\.?\s?u?\.?\s?g\b)`
const SAYS = { approves: new RegExp(`\\baprobarea${ORDINANCE}`, 'u'), rejects: new RegExp(`\\brespingerea${ORDINANCE}`, 'u') } as const
/** „Proiect de Lege privind", „Propunere legislativă pentru": the words before what a bill does. */
const OPENING = String.raw`^\W*(?:(?:proiect(?:ul)?|de|legea?|legii|propunere(?:a)?|legislativa|pentru|privind)\s+)*`
const TITLED = { approves: new RegExp(OPENING + `aprobarea${ORDINANCE}`, 'u'), rejects: new RegExp(OPENING + `respingerea${ORDINANCE}`, 'u') } as const
/** What the title of a bill on an ordinance of the Government says of it; undefined for any other bill, also one that changes a law approving one. */
export function titleStance(title: string): Stance | undefined {
  const text = foldText(title)
  return (['approves', 'rejects'] as const).find((stance) => TITLED[stance].test(text))
}
/** A chamber that let the term pass has adopted the bill as it came: the third sentence of art. 75 (2) of the Constitution, and of art. 115 (5) for ordinances. */
const TACIT = /depasirii termen|teza a iii/u
const isTacit = ({ description }: BillShareStep) => TACIT.test(foldText(description ?? ''))

export type Decision = {
  readonly kind: 'adopted' | 'rejected'
  readonly day: string
  /** What the text the chamber decided on says of the ordinance: `as it came` by the passing of the term; null when the steps do not say. */
  readonly stance: Stance | 'as it came' | null
  /** By the passing of the term: the chamber did not vote. */
  readonly tacit: boolean
}

/** What several rows of one day say of the ordinance; „unclear" when they say both. */
export function stanceOf(rows: readonly BillShareStep[]): Decision['stance'] | 'unclear' {
  const texts = rows.map(({ description }) => foldText(description ?? ''))
  const said = (['approves', 'rejects'] as const).filter((stance) => texts.some((text) => SAYS[stance].test(text)))
  return said.length > 1 ? 'unclear' : (said[0] ?? (rows.some(isTacit) ? 'as it came' : null))
}

/** How many days `earlier` lies before `day`; without end where it lies after it or has no date. */
const daysBefore = (day: string, earlier: string | null | undefined) => (earlier && earlier <= day ? (Date.parse(day) - Date.parse(earlier)) / 86_400_000 : Infinity)

const isDecision = ({ stepKind }: BillShareStep) => stepKind === 'adopted' || stepKind === 'rejected'
/** A step that says a text was adopted, whatever kind the source gives it: of a law that came back it gives none. */
const saysAdopted = (step: BillShareStep) => isDecision(step) || /\badoptat/u.test(foldText(step.description ?? ''))

/**
 * The decisions of a chamber, one a day, the first first; „unclear" when a day's rows contradict one another, or two days' without a challenge between them. The source's `tacit_adoption` is
 * no decision: its rows say that the chamber gave itself a longer term. Rows without a chamber repeat another record: they count for what they say.
 */
export function decisionsOf(steps: readonly BillShareStep[], chamber: ChamberCode): readonly Decision[] | 'unclear' {
  const days = [...new Set(steps.flatMap((step) => (isDecision(step) && step.chamberCode === chamber && step.eventDate ? [step.eventDate] : [])))].sort()
  const all = days.map((day) => {
    const rows = steps.filter((step) => step.eventDate === day && (step.chamberCode === chamber || !step.chamberCode))
    const kinds = [...new Set(rows.filter(isDecision).map(({ stepKind }) => stepKind as Decision['kind']))]
    // The records of the two chambers may date one adoption some days apart, and only one of them say that the term had passed.
    const tacit = kinds[0] === 'adopted' && steps.some((step) => step.chamberCode === chamber && saysAdopted(step) && isTacit(step) && daysBefore(day, step.eventDate) <= 31)
    return { day, kind: kinds.length === 1 ? kinds[0]! : 'unclear', stance: stanceOf(rows.filter(saysAdopted)), tacit } as const
  })
  const turned = all.some(({ kind, day }, index) => index > 0 && kind !== all[index - 1]!.kind && !wasChallenged(steps, all[index - 1]!.day, day))
  return turned || all.some(({ kind, stance }) => kind === 'unclear' || stance === 'unclear') ? 'unclear' : (all as readonly Decision[])
}

const FAVOURABLE = /\braport[^.;]{0,60}\bfavorabil/u
const REJECTING = /\brespingere/u
/**
 * Whether the committees of the Chamber asked it, in the ninety days before it decided, to approve the ordinance, and none before to reject it:
 * the witness where the Chamber's own steps are silent. Of the ordinances whose steps do say what it adopted, such a report was right for 499
 * of 501. The Senate's are no witness: 15 of 982 were wrong. The source gives them another kind, `report_filed`.
 */
export function wasReported(steps: readonly BillShareStep[], day: string): boolean {
  const reports = steps.filter(({ stepKind, eventDate }) => stepKind === 'report_received' && eventDate && eventDate <= day)
  const says = (pattern: RegExp) => reports.filter(({ description }) => pattern.test(foldText(description ?? '')))
  return says(REJECTING).length === 0 && says(FAVOURABLE).some(({ eventDate }) => daysBefore(day, eventDate) <= 90)
}

/** „încetarea procedurii legislative prin desesizarea Camerei Deputaților; înaintare la Senat": the procedure ends in one chamber and begins in the other. */
const ENDS = /incetarea procedurii legislative/u
const HANDED = /desesizarea camerei deputatilor; ?inaintare la senat/u
const SENT_BACK = /trimiterea (?:propunerii|initiativei) legislative la camera deputatilor/u
/** The day the Chamber handed the bill to the Senate, `null` where no step has one; undefined where the steps give no reason for the end, or another one, or the Senate sent it back. */
export function handedToSenate(steps: readonly BillShareStep[]): string | null | undefined {
  const ends = steps.filter(({ description }) => ENDS.test(foldText(description ?? '')))
  if (ends.length === 0 || ends.some(({ description }) => !HANDED.test(foldText(description ?? '')))) return undefined
  const day = ends.reduce<string | null>((latest, { eventDate }) => (eventDate && (!latest || eventDate > latest) ? eventDate : latest), null)
  return day && steps.some(({ description, eventDate }) => eventDate && eventDate > day && SENT_BACK.test(foldText(description ?? ''))) ? undefined : day
}

/** Whether a text adopted after a day, as on a law that came back, says another thing of the ordinance than `stance`, or does not say. */
export function wasAdoptedOtherwise(steps: readonly BillShareStep[], after: string, stance: Stance): boolean {
  const later = steps.filter((step) => step.eventDate && step.eventDate > after && saysAdopted(step))
  return later.length > 0 && stanceOf(later) !== stance
}

const SAYS_DECIDED = { adopted: /\badoptat[ae]? de (?:catre )?(?:senat|camera)/u, rejected: /\brespins[ae]? de (?:catre )?(?:senat|camera)/u } as const
/** Whether a later row of the chamber says that it decided the other way: of a law that came back the source gives a decision no kind, only words. */
export function wentOtherwise(steps: readonly BillShareStep[], chamber: ChamberCode, { kind, day }: Pick<Decision, 'kind' | 'day'>): boolean {
  const other = kind === 'adopted' ? 'rejected' : 'adopted'
  return steps.some(({ chamberCode, eventDate, description }) => {
    const text = foldText(description ?? '')
    return chamberCode === chamber && eventDate && eventDate > day && SAYS_DECIDED[other].test(text) && !SAYS_DECIDED[kind].test(text)
  })
}

/** A challenge at the Constitutional Court, or the President's request to look at the law again, from a day on and up to another: „asupra constituționalității", which every law passes, is none. */
export const wasChallenged = (steps: readonly BillShareStep[], from = '', to = '9'): boolean =>
  steps.some(({ description, eventDate }) => /neconstitu|reexamin/u.test(foldText(description ?? '')) && (!eventDate || (eventDate >= from && eventDate <= to)))
