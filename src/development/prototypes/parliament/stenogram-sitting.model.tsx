import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { parliamentAgendaPointsQuery, parliamentAgendasQuery, parliamentVotesQuery } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentChamberComposition, useParliamentSpeechContext, useParliamentTranscript } from '@/features/parliament/hooks/use-parliament-data'
import {
  buildStenogramSpeakerFacets,
  compareRomanianNames,
  countStenogramContributions,
  filterSegmentsBySpeakers,
  isSegmentVisibleForSpeakers,
  normalizeSpeakerSelection,
} from '@/features/parliament/lib/stenogram-speaker-filter'
import { buildFilteredStenogramToc, buildStenogramToc, segmentDomId, type StenogramTocEntry } from '@/features/parliament/lib/stenogram-toc'
import type { ParliamentStenogramSegment, ParliamentStenogramSession, ParliamentVoteSummary } from '@/schemas/parliament'

/**
 * The sitting prototype's reads and the facts it derives from them. Every read is an existing query of the feature
 * (the transcript, the chamber composition, the agendas, the agenda points, the votes), so adopting a variant moves no
 * transport. What the API does not serve is derived here in the open, each with the rule that produced it, and each
 * is listed as an API need in the RATIONALE.
 */

export const DEFAULT_SESSION_KEY = 'cdep:9095'

/** The page's own heading: where „back to top" returns focus. */
export const SITTING_TOP_ID = 'proto-sitting-top'
/** The reading column, the skip link's target. */
export const SITTING_READING_ID = 'proto-sitting-reading'

// ── the address ──────────────────────────────────────────────────────────────

function asStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (typeof value === 'number') return [String(value)]
  if (Array.isArray(value)) return value.flatMap((item) => (typeof item === 'string' ? [item] : typeof item === 'number' ? [String(item)] : []))
  return []
}

export type SittingSearchPatch = {
  readonly sesiune?: string
  readonly vorbitori?: readonly string[]
  readonly interventie?: string
}

/**
 * The real page's keys, on the prototype's address: `sesiune` stands for the route's `$sessionKey`, `vorbitori` and
 * `interventie` are the real search keys. Every write keeps the harness's own keys (`v`, `lang`).
 */
export function useSittingSearch() {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const sessionKey = typeof search.sesiune === 'string' && search.sesiune.trim() !== '' ? search.sesiune.trim() : DEFAULT_SESSION_KEY
  const rawSpeakers = search.vorbitori
  const speakers = useMemo(() => normalizeSpeakerSelection(asStrings(rawSpeakers)), [rawSpeakers])
  const interventie = typeof search.interventie === 'string' && search.interventie !== '' ? search.interventie : undefined
  const apply = useCallback(
    (patch: SittingSearchPatch) => {
      const next: Record<string, unknown> = { ...patch }
      if (patch.vorbitori !== undefined) next.vorbitori = patch.vorbitori.length > 0 ? [...patch.vorbitori] : undefined
      void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...next })) as never, replace: true, resetScroll: false })
    },
    [navigate],
  )
  return { sessionKey, speakers, interventie, apply }
}

// ── names and the chair ──────────────────────────────────────────────────────

/** Cedilla and comma letters read as one (the sources print both), lower case. */
export function foldRomanian(text: string): string {
  return text.replace(/ş/g, 'ș').replace(/Ş/g, 'Ș').replace(/ţ/g, 'ț').replace(/Ţ/g, 'Ț').toLocaleLowerCase('ro')
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The words that say who conducted the sitting: the served `presidingText`, and every note („Consemnare") that says
 * the sitting was conducted („conduse", „condusă", „prezidat"). Each line is cut where the secretaries begin
 * („asistat de …"), so a secretary who spoke is never read as a chair.
 *
 * Why not `presidingText` alone: on `cdep:9095` it names only the chair of the second part (one turn), while the
 * opening note names the chair of the first part (32 turns of 62).
 */
export function chairingText({ session, segments }: { readonly session: ParliamentStenogramSession; readonly segments: readonly ParliamentStenogramSegment[] }): string {
  const sources = [session.presidingText ?? '', ...segments.filter((segment) => segment.kind === 'CONTEXT' && /condus|prezidat/i.test(segment.text)).map((segment) => segment.text)]
  return sources
    .flatMap((text) => text.split(/\n+/))
    .map((line) => foldRomanian(line.split(/asist/i)[0] ?? ''))
    .join(' | ')
}

/** Is this printed name named, as a whole name, in the chairing words? */
export function namedAsChair(name: string, chairing: string): boolean {
  const folded = foldRomanian(name.trim())
  if (folded.length < 4) return false
  return new RegExp(`(^|[^\\p{L}-])${escapeRegExp(folded)}(?![\\p{L}-])`, 'u').test(chairing)
}

// ── the speakers ─────────────────────────────────────────────────────────────

export type SittingSpeaker = {
  /** As printed: the filter's value and the label. */
  readonly name: string
  readonly mandateKey?: string
  /** The mandate's group TODAY (latest legislature's roster), never the group on the sitting's day. */
  readonly group?: string
  readonly count: number
  readonly firstPosition: number
  /** Named as conducting the sitting in its own words (see `chairingText`). */
  readonly chair: boolean
  /** At least one turn the source recorded outside a mandate (a minister, a guest). */
  readonly guest: boolean
}

export function buildSittingSpeakers({
  segments,
  chairing,
  groupOf,
}: {
  readonly segments: readonly ParliamentStenogramSegment[]
  readonly chairing: string
  readonly groupOf: ReadonlyMap<string, string>
}): readonly SittingSpeaker[] {
  const facets = buildStenogramSpeakerFacets(segments)
  const firstPosition = new Map<string, number>()
  const mandateOf = new Map<string, string>()
  const guests = new Set<string>()
  for (const segment of segments) {
    const name = segment.speakerName?.trim()
    if (segment.kind !== 'SPEECH' || !segment.speechKey || !name) continue
    if (!firstPosition.has(name)) firstPosition.set(name, segment.position)
    const mandateKey = segment.mandateKey ?? segment.member?.mandateKey
    if (mandateKey && !mandateOf.has(name)) mandateOf.set(name, mandateKey)
    if (segment.speakerResolution === 'NON_MEMBER_CAPACITY') guests.add(name)
  }
  return facets.map((facet) => {
    const mandateKey = mandateOf.get(facet.speakerName)
    const group = mandateKey ? groupOf.get(mandateKey) : undefined
    return {
      name: facet.speakerName,
      ...(mandateKey ? { mandateKey } : {}),
      ...(group ? { group } : {}),
      count: facet.interventionCount,
      firstPosition: firstPosition.get(facet.speakerName) ?? 0,
      chair: namedAsChair(facet.speakerName, chairing),
      guest: guests.has(facet.speakerName),
    }
  })
}

/** Most turns first, then the Romanian name order. */
export function byTurns(a: SittingSpeaker, b: SittingSpeaker): number {
  return b.count - a.count || compareRomanianNames(a.name, b.name)
}

// ── the course of the sitting, from its own notes ────────────────────────────

export type SittingMomentKind = 'start' | 'pause' | 'chair' | 'end'

export type SittingMoment = {
  readonly position: number
  readonly kind: SittingMomentKind
  /** The note's first sentence, as printed (shortened). */
  readonly label: string
  /** The printed clock time, for the start and the end only (the session's own fields). */
  readonly time?: string
}

function firstSentence(text: string): string {
  const line = text.trim().split(/\n+/)[0] ?? ''
  const sentence = line.replace(/^\(|\)$/g, '').split(/(?<=[.!?])\s/)[0] ?? line
  return sentence.length > 110 ? `${sentence.slice(0, 108).trimEnd()}…` : sentence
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

export function buildSittingMoments({ segments, session }: { readonly segments: readonly ParliamentStenogramSegment[]; readonly session: ParliamentStenogramSession }): readonly SittingMoment[] {
  const moments: SittingMoment[] = []
  for (const segment of segments) {
    if (segment.kind !== 'CONTEXT') continue
    const kind = momentKindOf(segment.text)
    if (!kind) continue
    const time = kind === 'start' ? session.startTimeText : kind === 'end' ? session.endTimeText : undefined
    moments.push({ position: segment.position, kind, label: firstSentence(segment.text), ...(time ? { time } : {}) })
  }
  return moments
}

// ── the agenda planned for the day (Chamber of Deputies only) ────────────────

export type PlannedAgenda = {
  readonly agendaKey: string
  /** The days the published agenda covers, `YYYY-MM-DD`. */
  readonly days: readonly string[]
  readonly itemCount: number
  /** `exact` only when the agenda's sitting names this stenogram; the rest is a same-day candidate. */
  readonly link: 'exact' | 'candidate'
}

// ── the whole read ───────────────────────────────────────────────────────────

const VOTES_OF_THE_DAY = 50

function voteChamberOf(chamber: string | undefined): 'camera' | 'senat' | 'comun' | undefined {
  if (chamber === 'camera_deputatilor') return 'camera'
  if (chamber === 'senat') return 'senat'
  if (chamber === 'comun') return 'comun'
  return undefined
}

/** The day's votes in the order they were held: by division number when served, else the server's order reversed. */
function inHeldOrder(votes: readonly ParliamentVoteSummary[]): readonly ParliamentVoteSummary[] {
  if (votes.every((vote) => vote.divisionNumber !== undefined)) return [...votes].sort((a, b) => (a.divisionNumber ?? 0) - (b.divisionNumber ?? 0))
  return [...votes].reverse()
}

export function useSittingModel() {
  const { sessionKey, speakers: speakerSelection, interventie, apply } = useSittingSearch()
  const transcript = useParliamentTranscript(sessionKey)
  const session = transcript.data?.session
  const segments = useMemo(() => transcript.data?.segments ?? [], [transcript.data])
  const filterActive = speakerSelection.length > 0

  // Groups: the current roster of both chambers (one read each, shared with the members pages). A mandate of an
  // earlier legislature is not in it, so an older sitting shows no group rather than a wrong one.
  const camera = useParliamentChamberComposition('camera')
  const senat = useParliamentChamberComposition('senat')
  const groupOf = useMemo(() => {
    const map = new Map<string, string>()
    for (const composition of [camera.data, senat.data]) for (const seat of composition?.seats ?? []) if (seat.memberId) map.set(seat.memberId, seat.groupName)
    return map
  }, [camera.data, senat.data])

  const chairing = useMemo(() => (session ? chairingText({ session, segments }) : ''), [session, segments])
  const speakers = useMemo(() => buildSittingSpeakers({ segments, chairing, groupOf }), [segments, chairing, groupOf])
  const speakerByName = useMemo(() => new Map(speakers.map((speaker) => [speaker.name, speaker])), [speakers])
  const moments = useMemo(() => (session ? buildSittingMoments({ segments, session }) : []), [segments, session])
  const totalContributions = useMemo(() => countStenogramContributions(segments), [segments])

  const visibleSegments = useMemo(() => (filterActive ? filterSegmentsBySpeakers({ segments, speakerNames: speakerSelection }) : segments), [segments, speakerSelection, filterActive])
  const visibleContributions = useMemo(() => countStenogramContributions(visibleSegments), [visibleSegments])
  const toc: readonly StenogramTocEntry[] = useMemo(
    () => (filterActive ? buildFilteredStenogramToc({ segments, speakerNames: speakerSelection }) : buildStenogramToc(segments)),
    [segments, speakerSelection, filterActive],
  )
  const fullToc = useMemo(() => buildStenogramToc(segments), [segments])

  // ── the highlighted contribution (`?interventie=`), as the real page resolves it ──
  const selectedFromDocument = useMemo(() => (interventie ? segments.find((segment) => segment.speechKey === interventie) : undefined), [segments, interventie])
  const needsContext = Boolean(interventie) && !selectedFromDocument && Boolean(transcript.data)
  const context = useParliamentSpeechContext(needsContext ? (interventie ?? '') : '')
  const selected = useMemo(() => {
    if (selectedFromDocument) return selectedFromDocument
    const value = context.data
    if (!value || value.session.sessionKey !== sessionKey) return undefined
    const canonicalKey = value.redirect?.canonicalSpeechKey ?? value.segment?.speechKey
    return canonicalKey ? segments.find((segment) => segment.speechKey === canonicalKey) : undefined
  }, [selectedFromDocument, context.data, sessionKey, segments])
  const selectedVisible = isSegmentVisibleForSpeakers({ segment: selected, speakerNames: speakerSelection })
  const selectedPosition = selectedVisible ? selected?.position : undefined
  const unresolvedInterventie = Boolean(interventie) && !selected && Boolean(transcript.data) && !context.isLoading

  // ── the day's agenda and votes: same day, same chamber, labelled as such ──
  const date = session?.sessionDate
  const isCamera = session?.chamber === 'camera_deputatilor'
  const agendas = useQuery({ ...parliamentAgendasQuery(1, { sittingFrom: date ?? '', sittingTo: date ?? '' }), enabled: isCamera && Boolean(date) })
  const plannedAgenda: PlannedAgenda | undefined = useMemo(() => {
    if (!date) return undefined
    for (const agenda of agendas.data?.agendas ?? []) {
      const sitting = agenda.sittings.find((entry) => entry.date === date && entry.chamber === 'camera_deputatilor')
      if (!sitting) continue
      const days = [...new Set(agenda.sittings.flatMap((entry) => (entry.date ? [entry.date] : [])))].sort()
      return { agendaKey: agenda.agendaKey, days, itemCount: agenda.itemCount, link: sitting.stenogramSessionKey === sessionKey ? 'exact' : 'candidate' }
    }
    return undefined
  }, [agendas.data, date, sessionKey])
  const agendaPoints = useQuery({ ...parliamentAgendaPointsQuery(plannedAgenda?.agendaKey ?? ''), enabled: Boolean(plannedAgenda) })

  const voteChamber = voteChamberOf(session?.chamber)
  const votesRead = useQuery({ ...parliamentVotesQuery({ chamber: voteChamber, from: date, to: date, pageSize: VOTES_OF_THE_DAY }), enabled: Boolean(voteChamber && date) })
  const dayVotes = useMemo(() => inHeldOrder(votesRead.data?.votes ?? []), [votesRead.data])

  // ── jumps: scroll and focus, in the browser only ──
  const [pendingFocus, setPendingFocus] = useState<number | undefined>(undefined)
  useEffect(() => {
    if (pendingFocus === undefined) return
    const node = document.getElementById(segmentDomId(pendingFocus))
    if (node) {
      // Instant, not smooth: a smooth scroll lays out every off-screen block it passes and the target drifts. The
      // blocks around the target are laid out only now and replace their estimates, so it is aligned again until the
      // layout settles.
      node.scrollIntoView({ block: 'start' })
      node.focus({ preventScroll: true })
      for (const delay of [50, 200, 500]) window.setTimeout(() => node.scrollIntoView({ block: 'start' }), delay)
    }
    setPendingFocus(undefined)
  }, [pendingFocus])
  useEffect(() => {
    if (selectedPosition === undefined) return
    setPendingFocus(selectedPosition)
  }, [selectedPosition])

  /** The first turn of a speaker in what is on screen: the jump target of a name. */
  const firstVisibleTurn = useCallback(
    (name: string) => visibleSegments.find((segment) => segment.kind === 'SPEECH' && segment.speakerName === name)?.position,
    [visibleSegments],
  )

  const toggleSpeaker = useCallback(
    (name: string) => {
      const next = speakerSelection.includes(name) ? speakerSelection.filter((value) => value !== name) : [...speakerSelection, name]
      const keep = selected ? isSegmentVisibleForSpeakers({ segment: selected, speakerNames: next }) : true
      apply({ vorbitori: next, ...(keep ? {} : { interventie: undefined }) })
    },
    [apply, speakerSelection, selected],
  )
  const setSpeakers = useCallback(
    (values: readonly string[]) => {
      const next = normalizeSpeakerSelection(values)
      const keep = selected ? isSegmentVisibleForSpeakers({ segment: selected, speakerNames: next }) : true
      apply({ vorbitori: next, ...(keep ? {} : { interventie: undefined }) })
    },
    [apply, selected],
  )

  return {
    sessionKey,
    transcript,
    session,
    segments,
    visibleSegments,
    speakers,
    speakerByName,
    speakerSelection,
    filterActive,
    totalContributions,
    visibleContributions,
    moments,
    toc,
    fullToc,
    selected,
    selectedPosition,
    selectedHiddenByFilter: Boolean(selected) && !selectedVisible,
    unresolvedInterventie,
    groupsKnown: groupOf.size > 0,
    plannedAgenda,
    agendaRead: { isPending: isCamera && Boolean(date) && agendas.isPending, isError: agendas.isError },
    agendaPoints: agendaPoints.data ?? undefined,
    dayVotes,
    votesRead: {
      enabled: Boolean(voteChamber && date),
      isPending: votesRead.isPending,
      isError: votesRead.isError,
      total: votesRead.data?.total,
      hasMore: votesRead.data?.hasNextPage === true,
      retry: () => void votesRead.refetch(),
    },
    voteChamber,
    jumpTo: setPendingFocus,
    firstVisibleTurn,
    toggleSpeaker,
    setSpeakers,
    clearSpeakers: () => apply({ vorbitori: [] }),
    pickContribution: (speechKey: string) => apply({ interventie: speechKey }),
    openSitting: (key: string) => apply({ sesiune: key, vorbitori: [], interventie: undefined }),
  }
}

export type SittingModel = ReturnType<typeof useSittingModel>

// ── words ────────────────────────────────────────────────────────────────────

/**
 * The page's h1, built from the served date and chamber, one whole message per chamber (genitive inside the sentence).
 * The served title is not used: the API serves it in English for the Chamber („Sittings of the Chamber of Deputies of
 * December 7, 2026") and letter-spaced for the Senate („S T E N O G R A M Aședinței …").
 */
export function sittingHeading(chamber: string | undefined, day: string | undefined): string {
  if (day) {
    if (chamber === 'camera_deputatilor') return t`Ședința Camerei Deputaților din ${day}`
    if (chamber === 'senat') return t`Ședința Senatului din ${day}`
    if (chamber === 'comun') return t`Ședința comună a Camerei Deputaților și Senatului din ${day}`
    return t`Ședința din plen din ${day}`
  }
  if (chamber === 'camera_deputatilor') return t`Ședința Camerei Deputaților, fără dată în sursă`
  if (chamber === 'senat') return t`Ședința Senatului, fără dată în sursă`
  if (chamber === 'comun') return t`Ședința comună a Camerei Deputaților și Senatului, fără dată în sursă`
  return t`Ședință din plen, fără dată în sursă`
}

/** „luni" — the weekday of a served `YYYY-MM-DD`. */
export function weekdayOf(date: string | undefined, locale: string): string | undefined {
  if (!date) return undefined
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

/** „7 dec." — a short day without the year, for the list of an agenda's days. */
export function shortDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}

export function listOf(items: readonly string[], locale: string): string {
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items)
}
