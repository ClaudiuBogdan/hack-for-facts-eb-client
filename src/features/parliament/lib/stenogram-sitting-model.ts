import { t } from '@lingui/core/macro'
import type { ParliamentAgendaList, ParliamentChamber, ParliamentStenogramSegment, ParliamentStenogramSession, ParliamentVoteSummary } from '@/schemas/parliament'
import { isJointSittingTitle } from './agenda-format'
import { formatVotePrintedClock } from './formatting'
import { compareRomanianNames } from './stenogram-speaker-filter'

/**
 * What the sitting page derives from its reads (owner, 10 Dec 2026, variant A). Pure: the server's render and the
 * browser's read the same transcript and must draw the same figures. What the API does not serve (who chaired, who
 * is one speaker under two printed names, the course of the sitting) is derived here in the open, each with its rule.
 */

/** Cedilla and comma letters read as one (the sources print both), lower case. */
export function foldRomanian(text: string): string {
  return text.replace(/ş/g, 'ș').replace(/Ş/g, 'Ș').replace(/ţ/g, 'ț').replace(/Ţ/g, 'Ț').toLocaleLowerCase('ro')
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A contribution: a turn the source gave a permanent key. The unit of every count on the page. */
function isContribution(segment: ParliamentStenogramSegment): boolean {
  return segment.kind === 'SPEECH' && Boolean(segment.speechKey)
}

function mandateOf(segment: ParliamentStenogramSegment): string | undefined {
  return segment.mandateKey ?? segment.member?.mandateKey
}

// ── who chaired ──────────────────────────────────────────────────────────────

/** A note's line that says the sitting, or a part of it, was conducted by someone. */
const CONDUCTED = /condus|prezidat|înlocuit|inlocuit/i

/**
 * The printed names, among `names`, that the transcript names as conducting the sitting.
 *
 * The words read are the served `presidingText` and every line of a note („Consemnare") that says the sitting was
 * conducted („conduse", „condusă", „prezidat", „înlocuit de"). Each line is cut where the secretaries begin („asistat
 * de …"), so a secretary who spoke is never read as a chair. A name counts only as a whole name. When nothing matches
 * the answer is empty: the page then names no chair, never a guess.
 *
 * Why not `presidingText` alone: on `cdep:9095` it names only the chair of the second part (one turn), while the
 * opening note names the chair of the first part (32 turns of 62). The Senate prints no notes: there the field is all.
 */
export function sittingChairNames({
  presidingText,
  notes,
  names,
}: {
  readonly presidingText: string | null | undefined
  readonly notes: readonly string[]
  readonly names: readonly string[]
}): readonly string[] {
  const lines = [
    ...(presidingText ?? '').split(/\n+/),
    ...notes.flatMap((note) => note.split(/\n+/)).filter((line) => CONDUCTED.test(line)),
  ]
  const words = lines
    .map((line) => foldRomanian(line.split(/asist/i)[0] ?? ''))
    .filter((line) => line.trim() !== '')
    .join(' | ')
  if (words === '') return []
  return names.filter((name) => {
    const folded = foldRomanian(name.trim())
    // A whole name: two words at least, so a printed first name or title alone never matches.
    if (folded.split(/\s+/u).length < 2 || folded.length < 4) return false
    return new RegExp(`(^|[^\\p{L}-])${escapeRegExp(folded)}(?![\\p{L}-])`, 'u').test(words)
  })
}

// ── the speakers ─────────────────────────────────────────────────────────────

/** „Alexandru Nazare – ministrul finanțelor" → „Alexandru Nazare": a capacity printed after a spaced dash. */
function printedPerson(name: string): string {
  return (name.split(/\s[–—-]\s/u)[0] ?? name).trim()
}

export type SittingSpeaker = {
  /** The person: the mandate key where the source resolved one, else the printed name without a printed capacity. */
  readonly key: string
  /** The name shown: the printed variant with the most turns. */
  readonly name: string
  /** Every name printed for this person here: the filter's values (`vorbitori` holds printed names). */
  readonly names: readonly string[]
  readonly mandateKey?: string
  readonly count: number
  readonly firstPosition: number
  /** Named as conducting the sitting in its own words (`sittingChairNames`). */
  readonly chair: boolean
  /** At least one turn the source recorded outside a mandate (a minister, a guest). */
  readonly guest: boolean
}

type NameTally = { readonly name: string; count: number; firstPosition: number; mandateKey?: string; guest: boolean }

/**
 * The sitting's speakers, one per person. A printed name belongs to the mandate any of its turns resolved to; names
 * that share a mandate are one speaker (`cdep:7188` prints „Molnar Zsolt" and „Zsolt Molnar" for one deputy). A name
 * no turn resolved is one speaker per printed person, so „Alexandru Nazare" and „Alexandru Nazare – ministrul
 * finanțelor" are one (`senat:…:9811:0`), and it joins a resolved speaker printed under the same person's name. Names
 * are never reordered or re-spelt to find a match: that would be a guess.
 */
export function buildSittingSpeakers({
  segments,
  chairNames = [],
}: {
  readonly segments: readonly ParliamentStenogramSegment[]
  readonly chairNames?: readonly string[]
}): readonly SittingSpeaker[] {
  const tallies = new Map<string, NameTally>()
  for (const segment of segments) {
    const name = segment.speakerName?.trim()
    if (!isContribution(segment) || !name) continue
    const tally = tallies.get(name) ?? { name, count: 0, firstPosition: segment.position, guest: false }
    tally.count += 1
    tally.firstPosition = Math.min(tally.firstPosition, segment.position)
    const mandateKey = mandateOf(segment)
    if (mandateKey && !tally.mandateKey) tally.mandateKey = mandateKey
    if (segment.speakerResolution === 'NON_MEMBER_CAPACITY') tally.guest = true
    tallies.set(name, tally)
  }

  const mandateByPerson = new Map<string, string>()
  for (const tally of tallies.values()) {
    const person = printedPerson(tally.name)
    if (tally.mandateKey && !mandateByPerson.has(person)) mandateByPerson.set(person, tally.mandateKey)
  }

  const groups = new Map<string, NameTally[]>()
  for (const tally of tallies.values()) {
    const person = printedPerson(tally.name)
    const mandateKey = tally.mandateKey ?? mandateByPerson.get(person)
    const key = mandateKey ?? `name:${person}`
    groups.set(key, [...(groups.get(key) ?? []), tally])
  }

  const chairs = new Set(chairNames)
  return [...groups.entries()].map(([key, members]) => {
    const shown = [...members].sort((a, b) => b.count - a.count || a.name.length - b.name.length || compareRomanianNames(a.name, b.name))[0]
    const mandateKey = key.startsWith('name:') ? undefined : key
    return {
      key,
      name: shown?.name ?? '',
      names: members.map((member) => member.name).sort(compareRomanianNames),
      ...(mandateKey ? { mandateKey } : {}),
      count: members.reduce((sum, member) => sum + member.count, 0),
      firstPosition: Math.min(...members.map((member) => member.firstPosition)),
      chair: members.some((member) => chairs.has(member.name)),
      guest: members.some((member) => member.guest),
    }
  })
}

/** The sitting's speakers, chairs marked, from its own words. */
export function sittingSpeakers({
  session,
  segments,
}: {
  readonly session: Pick<ParliamentStenogramSession, 'presidingText'>
  readonly segments: readonly ParliamentStenogramSegment[]
}): readonly SittingSpeaker[] {
  const names = [...new Set(segments.flatMap((segment) => (isContribution(segment) && segment.speakerName?.trim() ? [segment.speakerName.trim()] : [])))]
  const notes = segments.filter((segment) => segment.kind === 'CONTEXT').map((segment) => segment.text)
  const chairNames = sittingChairNames({ presidingText: session.presidingText, notes, names })
  return buildSittingSpeakers({ segments, chairNames })
}

/** How many people spoke: the speakers figure, on the page and in its description. */
export function countSittingSpeakers(segments: readonly ParliamentStenogramSegment[]): number {
  return buildSittingSpeakers({ segments }).length
}

/** Most turns first, then the Romanian name order. */
export function byTurns(a: SittingSpeaker, b: SittingSpeaker): number {
  return b.count - a.count || compareRomanianNames(a.name, b.name)
}

/** The chairs in the order they first spoke. */
export function chairsInOrder(speakers: readonly SittingSpeaker[]): readonly SittingSpeaker[] {
  return speakers.filter((speaker) => speaker.chair).sort((a, b) => a.firstPosition - b.firstPosition)
}

/** Every printed name → its speaker: the document's lookup for a turn's head. */
export function speakersByPrintedName(speakers: readonly SittingSpeaker[]): ReadonlyMap<string, SittingSpeaker> {
  return new Map(speakers.flatMap((speaker) => speaker.names.map((name) => [name, speaker] as const)))
}

// ── the course of the sitting, from its own notes ────────────────────────────

export type SittingMomentKind = 'start' | 'pause' | 'chair' | 'end'

export type SittingMoment = {
  readonly position: number
  readonly kind: SittingMomentKind
  /** The printed clock time, for the start and the end only (the session's own fields). */
  readonly time?: string
}

/** Classifies a note by its first words; `undefined` for any other note (a reaction in the room, an oath). */
export function momentKindOf(text: string): SittingMomentKind | undefined {
  const folded = foldRomanian(text.trim())
  if (/^ședința a (î|i)nceput/.test(folded)) return 'start'
  if (/^după pauză/.test(folded)) return 'pause'
  if (/ședința s-a (î|i)ncheiat|lucrările s-au (î|i)ncheiat|s-a (î|i)nchis ședința/.test(folded)) return 'end'
  if (/conduse|condusă|prezidat/.test(folded)) return 'chair'
  return undefined
}

export function buildSittingMoments({
  segments,
  session,
}: {
  readonly segments: readonly ParliamentStenogramSegment[]
  readonly session: Pick<ParliamentStenogramSession, 'startTimeText' | 'endTimeText'>
}): readonly SittingMoment[] {
  const moments: SittingMoment[] = []
  for (const segment of segments) {
    if (segment.kind !== 'CONTEXT') continue
    const kind = momentKindOf(segment.text)
    if (!kind) continue
    const time = kind === 'start' ? session.startTimeText : kind === 'end' ? session.endTimeText : undefined
    moments.push({ position: segment.position, kind, ...(time ? { time } : {}) })
  }
  return moments
}

// ── the day's other reads: rosters, the plan, the votes ──────────────────────

const CHAMBER_BY_MANDATE_PREFIX: Readonly<Record<string, ParliamentChamber>> = { '1': 'senat', '2': 'camera' }

/**
 * The rosters worth reading for the speakers' groups: the sitting's own chamber (both for a joint sitting), and only
 * when a speaker holds a mandate of the roster's legislature (`legislature`, the latest: the only one the roster
 * serves). An older sitting reads none and shows no group rather than a wrong one.
 */
export function rosterChambersFor({
  chamber,
  speakers,
  legislature,
}: {
  readonly chamber: string | undefined
  readonly speakers: readonly SittingSpeaker[]
  readonly legislature: string
}): readonly ParliamentChamber[] {
  const own: readonly ParliamentChamber[] = chamber === 'camera_deputatilor' ? ['camera'] : chamber === 'senat' ? ['senat'] : chamber === 'comun' ? ['camera', 'senat'] : []
  const held = new Set<ParliamentChamber>()
  for (const speaker of speakers) {
    const [prefix, year] = speaker.mandateKey?.split(':') ?? []
    const mandateChamber = prefix ? CHAMBER_BY_MANDATE_PREFIX[prefix] : undefined
    if (mandateChamber && year === legislature) held.add(mandateChamber)
  }
  return own.filter((value) => held.has(value))
}

export type PlannedAgenda = {
  readonly agendaKey: string
  /** The days the published agenda covers, `YYYY-MM-DD`. */
  readonly days: readonly string[]
  readonly itemCount: number
  /** `exact` only when the agenda's sitting names this stenogram; the rest is a same-day candidate. */
  readonly link: 'exact' | 'candidate'
}

/** The Chamber's published agenda that plans a sitting on the day: a plan, never „what was debated". */
export function plannedAgendaFor({
  agendas,
  date,
  sessionKey,
  joint = false,
}: {
  readonly joint?: boolean
  readonly agendas: ParliamentAgendaList['agendas'] | undefined
  readonly date: string | undefined
  readonly sessionKey: string
}): PlannedAgenda | undefined {
  if (!date) return undefined
  // The Chamber publishes joint plans under its own chamber token too.
  const exact = agendas?.find((agenda) => agenda.sittings.some((entry) => entry.stenogramSessionKey === sessionKey))
  const plan = exact ?? agendas?.find((agenda) =>
    isJointSittingTitle(agenda.title) === joint &&
    agenda.sittings.some((entry) => entry.date === date && entry.chamber === 'camera_deputatilor' && !entry.stenogramSessionKey),
  )
  if (!plan) return undefined
  const days = [...new Set(plan.sittings.flatMap((entry) => (entry.date ? [entry.date] : [])))].sort()
  return { agendaKey: plan.agendaKey, days, itemCount: plan.itemCount, link: exact ? 'exact' : 'candidate' }
}

/** The votes register's chamber for the sitting's chamber. */
export function voteChamberOf(chamber: string | undefined): 'camera' | 'senat' | 'comun' | undefined {
  if (chamber === 'camera_deputatilor') return 'camera'
  if (chamber === 'senat') return 'senat'
  if (chamber === 'comun') return 'comun'
  return undefined
}

/**
 * The day's votes, the earliest first where every one has the hour the chamber printed. The Senate prints none: its
 * votes keep the server's order, which says nothing of when each was held. Never by `divisionNumber`: our loader's
 * count does not follow the hours (9 Dec 2026: 10:35, 10:36, 10:18).
 */
export function inHeldOrder(votes: readonly ParliamentVoteSummary[]): readonly ParliamentVoteSummary[] {
  const timed = votes.map((vote) => ({ vote, clock: formatVotePrintedClock(vote.heldAtSourceText) ?? '' }))
  if (timed.some(({ clock }) => clock === '')) return votes
  // The register comes latest first, so two votes of one minute are taken from its end.
  return timed.reverse().sort((a, b) => a.clock.localeCompare(b.clock)).map(({ vote }) => vote)
}

/**
 * The same-day votes the card lists. Only a page that holds the whole day (a counted total, every row read) is put in
 * order by the printed hour; a partial page keeps the register's order, so its first rows never pass for the
 * day's first votes.
 */
export function dayVotesShown(
  read: { readonly votes?: readonly ParliamentVoteSummary[]; readonly total?: number; readonly totalEstimated?: boolean } | undefined,
): { readonly list: readonly ParliamentVoteSummary[]; readonly complete: boolean } {
  const votes = read?.votes ?? []
  const complete = read !== undefined && read.totalEstimated !== true && read.total !== undefined && votes.length >= read.total
  return { list: complete ? inHeldOrder(votes) : votes, complete }
}

/** The same-day votes figure: the served total, only when counted (not estimated) and not zero. */
export function dayVotesFigure(read: { readonly total?: number; readonly totalEstimated?: boolean } | undefined): number | undefined {
  if (!read || read.totalEstimated === true || read.total === undefined || read.total <= 0) return undefined
  return read.total
}

// ── dates and lists, in UTC from the served day ──────────────────────────────

function utcDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

/** „luni" — the weekday of a served `YYYY-MM-DD`. */
export function weekdayOf(date: string | undefined, locale: string): string | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/u.test(date)) return undefined
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(utcDay(date))
}

/** „7 dec." — a short day without the year, for the list of an agenda's days. */
export function shortDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(utcDay(date))
}

/**
 * „A, B și C" in the reader's language (the catalogue's „{first} și {last}"). Not `Intl.ListFormat`: the app's `lib`
 * stops at ES2020, and the image build, which leaves out `src/development`, has no ES2021 Intl typings.
 */
export function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  const first = items.slice(0, -1).join(', ')
  const last = items[items.length - 1] ?? ''
  return t`${first} și ${last}`
}
