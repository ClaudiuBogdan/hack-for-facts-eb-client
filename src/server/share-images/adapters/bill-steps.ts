// What the steps of a bill say, read the same way for its own card and for a vote on it. The rule behind both cards: where the steps, the title
// and the count do not tell one story, the section's card is given.
import { foldText } from '@/features/parliament/lib/text-fold'
import { SMALL_FIGURE } from './bill-subject'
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
const textOf = ({ description }: BillShareStep) => foldText(description ?? '').replace(/\s+/gu, ' ').trim()
const isTacit = (step: BillShareStep) => TACIT.test(textOf(step))
const COUNTED = /pentru\)?\s*:?\s*(?:pentru)?=\s*\d/u

/** What several rows say of the ordinance; „unclear" when they say both. */
export function stanceOf(rows: readonly BillShareStep[]): Decision['stance'] | 'unclear' {
  const texts = rows.map(textOf)
  const said = (['approves', 'rejects'] as const).filter((stance) => texts.some((text) => SAYS[stance].test(text)))
  return said.length > 1 ? 'unclear' : (said[0] ?? (rows.some(isTacit) ? 'as it came' : null))
}

/** What a chamber decided on a bill, once: a law that came back (`cameBack`) has no such decisions. */
export type Decision = {
  readonly kind: 'adopted' | 'rejected'
  readonly day: string | null
  /** What the text the chamber adopted says of the ordinance: `as it came` by the passing of the term; null when the steps do not say. */
  readonly stance: Stance | 'as it came' | null
  /** By the passing of the term: the chamber did not vote. */
  readonly tacit: boolean
}
const isKind = ({ stepKind }: BillShareStep) => stepKind === 'adopted' || stepKind === 'rejected'

/**
 * What a chamber decided. The source writes a decision down several times, some of them weeks later: it is of the day of its count, else, where
 * the term had passed, of the first day that says so, else of the last. The rows without a chamber repeat another record: they count for what they
 * say of the text. Null where there is none, „unclear" where they contradict one another.
 */
export function decisionOf(steps: readonly BillShareStep[], chamber: ChamberCode): Decision | 'unclear' | null {
  const own = steps.filter((step) => step.eventDate && step.chamberCode === chamber && (isKind(step) || (!step.stepKind && isTacit(step))))
  if (own.length === 0) return null
  const other = chamber === 'CD' ? /adoptat[a-z]* de (?:catre )?senat/u : /adoptat[a-z]* de (?:catre )?camera/u
  const rows = steps.filter((step) => own.includes(step) || (!step.chamberCode && own.some(({ eventDate }) => eventDate === step.eventDate) && /\badoptat/u.test(textOf(step)) && !other.test(textOf(step))))
  const kinds = new Set(own.map(({ stepKind }) => stepKind ?? 'adopted'))
  const stance = stanceOf(rows)
  if (kinds.size > 1 || stance === 'unclear') return 'unclear'
  const days = (of: readonly BillShareStep[]) => of.map(({ eventDate }) => eventDate!).sort()
  const kind = kinds.has('rejected') ? 'rejected' : 'adopted'
  const counted = days(rows.filter((step) => COUNTED.test(textOf(step)))).pop()
  const passed = !counted ? days(own.filter(isTacit))[0] : undefined
  return { kind, day: counted ?? passed ?? days(own).pop()!, stance, tacit: passed !== undefined }
}

/**
 * Whether the law came back to the chambers, or may have: the President asked them to look at it again, or it was challenged at the
 * Constitutional Court. What they decided then the source writes in words, late, or not at all: of such a law the card names the chambers and no
 * more. „Asupra constituționalității", the right every law is laid out for, is none.
 */
export const cameBack = (steps: readonly BillShareStep[]): boolean => steps.some((step) => /neconstitu|reexamin|obiectiunile/u.test(textOf(step)))

/** The rows by which a chamber adopted a text, of a law that came back too: those have no kind, only words. */
const adoptions = (steps: readonly BillShareStep[]) =>
  steps
    .filter((step) => step.eventDate && (step.stepKind === 'adopted' || /^\W*legea [^;]*?\badoptata de/u.test(textOf(step))))
    .sort((a, b) => a.eventDate!.localeCompare(b.eventDate!))

/** What the text adopted last says of the ordinance: what all adopted ones say; where they differ, that of the chamber that decides, if it is the last. */
export function lastStance(steps: readonly BillShareStep[], deciding: ChamberCode): Stance | null {
  const rows = adoptions(steps)
  const last = rows[rows.length - 1]?.eventDate
  const all = stanceOf(rows)
  const stance = all === 'unclear' ? stanceOf(rows.filter(({ eventDate, chamberCode }) => eventDate === last && chamberCode === deciding)) : all
  return stance === 'approves' || stance === 'rejects' ? stance : null
}

/** The last title an adoption gives; the bill may have been filed under another. */
export function lastTitle(steps: readonly BillShareStep[]): string | null {
  const rows = adoptions(steps)
  return [...new Set(rows.map(({ eventDate }) => eventDate))].reduce<string | null>((latest, day) => adoptedTitle(rows.filter(({ eventDate }) => eventDate === day)) ?? latest, null)
}

/** What follows a title in the row that gives it. */
const AFTER_TITLE = /\s*(?:rezultat vot|vot majoritar|consulta[tțţ]i|forma (?:adoptat|pentru|reexaminat)|adresa p|adoptare cu).*$/isu
/** Cut by the source. */
const NOT_WHOLE = /\.{3}|…/u
/**
 * The title of the text a chamber adopted, where its decision gives one: „titlu: PL pentru modificarea Legii nr.50/1991". A bill may have been
 * filed under another. Null where no row gives it whole; of two records the one that kept the small figure of „alin. (2¹)", or its diacritics.
 */
export function adoptedTitle(rows: readonly BillShareStep[]): string | null {
  const titles = rows.flatMap(({ description }) => {
    const [, before, after] = description?.match(/^(.*?)titlul?\s*:\s*(.+)$/isu) ?? []
    if (before === undefined || after === undefined) return []
    const given = after.replace(AFTER_TITLE, '').replace(/\s*„$/u, '').trim()
    const inBrackets = before.lastIndexOf('(') > before.lastIndexOf(')') && given.includes(')') ? given.slice(0, given.lastIndexOf(')')).trim() : given
    const title = /^["'„”“].*["'”“]$/su.test(inBrackets) ? inBrackets.slice(1, -1) : inBrackets.replace(/^["'„”“]+/u, '')
    // Some leave out a word: „Legea completarea Legii …”.
    const plain = title.replace(/^(?:pl(?:-?x)?|legea?)\s+(?=\p{L}+rea\s)/iu, '')
    return NOT_WHOLE.test(title) ? [] : [plain.replace(/^(?:pl(?:-?x)?|legea?|proiet\S*(?: de lege)?)\s+(?=(?:pentru|privind|de|referitoare)\s)/iu, 'Proiect de Lege ').trim()]
  })
  const marks = (title: string) => (SMALL_FIGURE.test(title) || /indice/iu.test(title) ? 1000 : 0) + (title.match(/[ăâîșşțţ]/giu)?.length ?? 0)
  return titles.reduce<string | null>((best, title) => (best === null || marks(title) > marks(best) ? title : best), null)
}

/** How many days `earlier` lies before `day`; without end where it lies after it or has no date. */
const daysBefore = (day: string, earlier: string | null | undefined) => (earlier && earlier <= day ? (Date.parse(day) - Date.parse(earlier)) / 86_400_000 : Infinity)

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
