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

export type Decision = {
  /** `unknown`: the bill came back to the chamber, and no step says what it decided then. */
  readonly kind: 'adopted' | 'rejected' | 'unknown'
  readonly day: string | null
  /** What the text the chamber decided on says of the ordinance: `as it came` by the passing of the term; null when the steps do not say. */
  readonly stance: Stance | 'as it came' | null
  /** By the passing of the term: the chamber did not vote. */
  readonly tacit: boolean
  /** The rows that say it. */
  readonly rows: readonly BillShareStep[]
}
const UNKNOWN: Decision = { kind: 'unknown', day: null, stance: null, tacit: false, rows: [] }

const NAMES = { SE: 'senat(?:ului)?', CD: 'camer(?:a|ei) deputatilor' } as const
/** Of a bill that came back the source gives a decision no kind, only words, and sometimes the other chamber's code: „legea pentru respingerea ordonanței adoptată de Camera Deputaților (ca urmare a cererii de reexaminare)". */
const told = (chamber: ChamberCode) =>
  [
    // „Examined again, the form adopted by the Senate" stands beside refusals too.
    [new RegExp(`^legea a fost reexaminata (?:de|la) ${NAMES[chamber]}|^plenul ${NAMES[chamber]} (?:admite obiectiunile|adopta raportul)`, 'u'), 'unknown'],
    // Before the next one: „Forma adoptată de Senat" may be the name of what is attached to it.
    [new RegExp(`^\\W*legea este respinsa de (?:catre )?${NAMES[chamber]}`, 'u'), 'rejected'],
    [new RegExp(`^\\W*legea [^;]*?\\badoptata de (?:catre )?${NAMES[chamber]}|^plenul ${NAMES[chamber]} respinge obiectiunile|^de ${NAMES[chamber]} \\(adoptat`, 'u'), 'adopted'],
  ] as const
const TOLD = { CD: told('CD'), SE: told('SE') } as const

/** What a step says the chamber decided; undefined for any other step. The source's `tacit_adoption` is none: its rows say that the chamber gave itself a longer term. */
function decidedIn(step: BillShareStep, chamber: ChamberCode): Decision['kind'] | undefined {
  if (step.stepKind === 'adopted' || step.stepKind === 'rejected') return step.chamberCode === chamber ? step.stepKind : undefined
  const text = textOf(step)
  return TOLD[chamber].find(([pattern]) => pattern.test(text))?.[1]
}

type Told = {
  readonly chamber: ChamberCode
  readonly day: string
  readonly kind: Decision['kind'] | 'unclear'
  readonly rows: readonly BillShareStep[]
  /** The words themselves say that the law had come back. */
  readonly anew: boolean
  /** No more than the source's own kind: no words that it is a law's. */
  readonly bare: boolean
}
/** What a chamber decided, day by day. Rows without a chamber repeat another record: they count for what they say of the text. */
function daysOf(steps: readonly BillShareStep[], chamber: ChamberCode): readonly Told[] {
  const other = new RegExp(`adoptat[a-z]* de (?:catre )?${NAMES[chamber === 'CD' ? 'SE' : 'CD']}`, 'u')
  const days = [...new Set(steps.flatMap((step) => (step.eventDate && decidedIn(step, chamber) ? [step.eventDate] : [])))]
  return days.map((day) => {
    const ofDay = steps.filter(({ eventDate }) => eventDate === day)
    const kinds = [...new Set(ofDay.map((step) => decidedIn(step, chamber)).filter((kind) => kind === 'adopted' || kind === 'rejected'))]
    const rows = ofDay.filter((step) => decidedIn(step, chamber) || (step.chamberCode === null && /\badoptat/u.test(textOf(step)) && !other.test(textOf(step))))
    const own = rows.filter((step) => decidedIn(step, chamber))
    const anew = own.some((step) => /reexamina/u.test(textOf(step)))
    const bare = own.every(({ stepKind }) => stepKind === 'adopted' || stepKind === 'rejected')
    return { chamber, day, kind: kinds.length > 1 ? 'unclear' : (kinds[0] ?? 'unknown'), rows, anew, bare } as const
  })
}

/** The acts that bring a law back: the President's request, a challenge at the Constitutional Court and its decision, its registration for it. */
const BRINGS_BACK = /^\W*(?:presedintele romaniei (?:solicita|cere) reexaminarea|(?:s-a depus )?sesizare de neconstitu|curtea constitutionala|inregistrat la senat pentru reexaminare)/u
/** Of these, the ones after which both chambers decide again: a challenge may be turned down. */
const SENDS_BACK = /^\W*(?:presedintele romaniei (?:solicita|cere) reexaminarea|curtea constitutionala accepta)/u

/**
 * The rows of one chamber with nothing between them that would make it decide again are one decision, written down several times: on the
 * day of its count; else, where the term had passed, on the first day that says so; else on the last. Null when they contradict one another.
 */
function oneOf(run: readonly Told[]): Decision | null {
  const known = run.filter(({ kind }) => kind !== 'unknown')
  if (known.length === 0) return { ...UNKNOWN, day: run[run.length - 1]!.day }
  const kind = known[0]!.kind
  const rows = known.flatMap((told) => told.rows)
  const stance = stanceOf(rows)
  if (kind === 'unclear' || stance === 'unclear' || known.some((told) => told.kind !== kind)) return null
  const counted = known.filter((told) => told.rows.some((row) => COUNTED.test(textOf(row)))).pop()
  const passed = !counted ? known.find((told) => told.rows.some(isTacit)) : undefined
  return { kind: kind as 'adopted' | 'rejected', day: (counted ?? passed ?? known[known.length - 1]!).day, stance, tacit: passed !== undefined, rows }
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

const lastOf = <T,>(list: readonly T[]): T | undefined => list[list.length - 1]

type Round = { readonly anew: boolean; readonly told: readonly Told[] }
/**
 * The bill's rounds: a law comes back only after both chambers have decided on it, so an act dated between their two decisions, as the
 * publication of the Court's own may be, begins none. Where no step tells of an act, the words of a decision do. A last round without a
 * decision: the law was sent back, and the record does not say what they decided then.
 */
function roundsOf(steps: readonly BillShareStep[], first: ChamberCode, second: ChamberCode): readonly Round[] {
  const decisions = [...daysOf(steps, first), ...daysOf(steps, second)].sort((a, b) => a.day.localeCompare(b.day) || Number(a.chamber === second) - Number(b.chamber === second))
  const daysOfActs = (pattern: RegExp) => steps.flatMap((step) => (step.eventDate && !decidedIn(step, 'CD') && !decidedIn(step, 'SE') && pattern.test(textOf(step)) ? [step.eventDate] : []))
  const acts = daysOfActs(BRINGS_BACK)
  const both = ({ told }: Round) => told.some(({ chamber }) => chamber === first) && told.some(({ chamber }) => chamber === second)
  const rounds = decisions.reduce<Round[]>((all, told) => {
    const round = lastOf(all)!
    const latest = lastOf(round.told)
    const back = both(round) ? acts.some((act) => act >= latest!.day && act < told.day) || (told.anew && told.chamber !== latest!.chamber) : told.anew && !round.anew
    return back ? [...all, { anew: true, told: [told] }] : [...all.slice(0, -1), { ...round, told: [...round.told, told] }]
  }, [{ anew: false, told: [] }])
  const last = lastOf(rounds)!
  return both(last) && daysOfActs(SENDS_BACK).some((act) => act > lastOf(last.told)!.day) ? [...rounds, { anew: true, told: [] }] : rounds
}

/** What each chamber decided in the last round; „unclear" when the steps contradict one another. */
export type LastRound = { readonly first: Decision | null; readonly second: Decision | null; /** The second chamber decided before the first. */ readonly turned: boolean; /** The last title an adoption gives, in any round. */ readonly title: string | null; /** What the adopted texts of all rounds say of the ordinance. */ readonly voices: readonly Stance[]; /** What the text says that lay before the chambers in the last round: the one adopted before it came back. Null in the first round. */ readonly came: Stance | null }
export function lastRound(steps: readonly BillShareStep[], first: ChamberCode, second: ChamberCode): LastRound | 'unclear' {
  const rounds = roundsOf(steps, first, second)
  const { anew, told } = lastOf(rounds)!
  const runs = told.reduce<Told[][]>((list, one) => (lastOf(list)?.[0]!.chamber === one.chamber ? [...list.slice(0, -1), [...lastOf(list)!, one]] : [...list, [one]]), [])
  // In the first round a bare row of the first chamber after the other one decided repeats its old decision.
  if (!anew && runs.length > 1 && lastOf(runs)!.every(({ chamber, bare }) => chamber === first && bare)) runs.pop()
  const decisions = runs.map((run) => ({ chamber: run[0]!.chamber, decision: oneOf(run) }))
  if (decisions.some(({ decision }) => decision === null)) return 'unclear'
  const latest = (chamber: ChamberCode) => decisions.filter((one) => one.chamber === chamber).pop()?.decision ?? (anew ? UNKNOWN : null)
  const [ofFirst, ofSecond] = [latest(first), latest(second)]
  const title = rounds.flatMap((round) => round.told).reduce<string | null>((latest, { kind, rows }) => (kind === 'adopted' ? (adoptedTitle(rows) ?? latest) : latest), null)
  const adopted = rounds.flatMap((round) => round.told).filter(({ kind }) => kind === 'adopted')
  const voices = (['approves', 'rejects'] as const).filter((stance) => adopted.some(({ rows }) => rows.some((row) => SAYS[stance].test(textOf(row)))))
  const came = rounds.slice(0, -1).flatMap((round) => round.told).reduce<Stance | null>((latest, { kind, rows }) => {
    const stance = kind === 'adopted' ? stanceOf(rows) : null
    return stance === 'approves' || stance === 'rejects' ? stance : latest
  }, null)
  return { first: ofFirst, second: ofSecond, title, voices, came, turned: Boolean(ofFirst?.day && ofSecond?.day && ofFirst.day > ofSecond.day) }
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

/** A challenge at the Constitutional Court, or the President's request to look at the law again, from a day on and up to another: „asupra constituționalității", which every law passes, is none. */
export const wasChallenged = (steps: readonly BillShareStep[], from = '', to = '9'): boolean =>
  steps.some(({ description, eventDate }) => /neconstitu|reexamin/u.test(foldText(description ?? '')) && (!eventDate || (eventDate >= from && eventDate <= to)))
