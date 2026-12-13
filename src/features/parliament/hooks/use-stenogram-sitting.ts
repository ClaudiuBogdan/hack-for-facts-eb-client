import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { ParliamentStenogramReaderSearch } from '@/schemas/parliament'
import { speechFocusKey } from '../lib/speech-focus'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { buildSittingMoments, chairsInOrder, sittingSpeakers, speakersByPrintedName, type SittingSpeaker } from '../lib/stenogram-sitting-model'
import { countStenogramContributions, filterSegmentsBySpeakers, isSegmentVisibleForSpeakers, normalizeSpeakerSelection } from '../lib/stenogram-speaker-filter'
import { buildFilteredStenogramToc, buildStenogramToc, segmentDomId } from '../lib/stenogram-toc'
import { useParliamentSpeechContext, useParliamentTranscript } from './use-parliament-data'
import { useStenogramSittingDay } from './use-stenogram-sitting-day'

/** The page's keys this hook writes; the language is carried over from the address. */
type SittingSearch = Pick<ParliamentStenogramReaderSearch, 'interventie' | 'vorbitori'>

/**
 * The sitting page's state: the transcript the server seeded, the speaker filter and the highlighted contribution from
 * the address (`vorbitori`, `interventie`), and the jumps. Everything on screen reads the same VISIBLE blocks, so the
 * text, the points and the counts can never describe different documents.
 */
export function useStenogramSitting({ sessionKey, search }: { readonly sessionKey: string; readonly search: ParliamentStenogramReaderSearch }) {
  const navigate = useNavigate()
  const transcript = useParliamentTranscript(sessionKey)
  const session = transcript.data?.session
  const segments = useMemo(() => transcript.data?.segments ?? [], [transcript.data])

  const speakerSelection = useMemo(() => search.vorbitori ?? [], [search.vorbitori])
  const filterActive = speakerSelection.length > 0

  const speakers = useMemo(() => (session ? sittingSpeakers({ session, segments }) : []), [session, segments])
  const speakerByName = useMemo(() => speakersByPrintedName(speakers), [speakers])
  const chairs = useMemo(() => chairsInOrder(speakers), [speakers])
  const moments = useMemo(() => (session ? buildSittingMoments({ segments, session }) : []), [segments, session])
  const totalContributions = useMemo(() => countStenogramContributions(segments), [segments])

  const visibleSegments = useMemo(() => (filterActive ? filterSegmentsBySpeakers({ segments, speakerNames: speakerSelection }) : segments), [segments, speakerSelection, filterActive])
  const visibleContributions = useMemo(() => countStenogramContributions(visibleSegments), [visibleSegments])
  // The printed points follow the VISIBLE document: under a filter, only the sections that still hold a selected
  // speaker, each anchored at its first visible turn.
  const toc = useMemo(() => (filterActive ? buildFilteredStenogramToc({ segments, speakerNames: speakerSelection }) : buildStenogramToc(segments)), [segments, speakerSelection, filterActive])
  const hasPrintedPoints = useMemo(() => segments.some((segment) => segment.kind === 'AGENDA_HEADING'), [segments])

  // ── the highlighted contribution ─────────────────────────────────────────
  const interventie = search.interventie
  const selectedFromDocument = useMemo(() => (interventie ? segments.find((segment) => segment.speechKey === interventie) : undefined), [segments, interventie])
  // A LEGACY key never appears as a block's `speechKey`. The document is complete, so "not found here" is conclusive:
  // resolve the key through the server's redirect map.
  const needsContext = Boolean(interventie) && !selectedFromDocument && Boolean(transcript.data)
  const context = useParliamentSpeechContext(needsContext ? (interventie ?? '') : '')
  const selected = useMemo(() => {
    if (selectedFromDocument) return selectedFromDocument
    const value = context.data
    if (!value || value.session.sessionKey !== sessionKey) return undefined
    const canonicalKey = speechFocusKey(value)
    return canonicalKey ? segments.find((segment) => segment.speechKey === canonicalKey) : undefined
  }, [selectedFromDocument, context.data, sessionKey, segments])
  const selectedVisible = isSegmentVisibleForSpeakers({ segment: selected, speakerNames: speakerSelection })
  const selectedPosition = selectedVisible ? selected?.position : undefined
  const unresolvedInterventie = Boolean(interventie) && !selected && Boolean(transcript.data) && !context.isPending

  // ── the one write path to the address ────────────────────────────────────
  const applySearch = useCallback(
    (next: SittingSearch) => {
      const own: SittingSearch = {
        ...(next.interventie ? { interventie: next.interventie } : {}),
        ...(next.vorbitori && next.vorbitori.length > 0 ? { vorbitori: [...next.vorbitori] } : {}),
      }
      void navigate({
        to: '/parlament/stenograme/sedinte/$sessionKey',
        params: { sessionKey },
        // The page's own keys, and the language: nothing else of the address.
        search: ((previous: Record<string, unknown>) => ({ ...own, ...parliamentSiteKeys(previous) })) as never,
        replace: true,
        resetScroll: false,
      })
    },
    [navigate, sessionKey],
  )

  /**
   * Changing the filter is when the deep link is reconciled: a contribution the new selection hides is dropped, but
   * only when we know which block it names. An unresolved legacy key is kept: it may still resolve.
   */
  const setSpeakers = useCallback(
    (values: readonly string[]) => {
      const next = normalizeSpeakerSelection(values)
      const keep = Boolean(interventie) && (!selected || isSegmentVisibleForSpeakers({ segment: selected, speakerNames: next }))
      applySearch({ ...(keep ? { interventie } : {}), vorbitori: next })
    },
    [applySearch, interventie, selected],
  )

  /** A speaker is on when any of their printed names is selected; a toggle takes all of them in or out. */
  const isSpeakerOn = useCallback((speaker: SittingSpeaker) => speaker.names.some((name) => speakerSelection.includes(name)), [speakerSelection])
  const toggleSpeaker = useCallback(
    (speaker: SittingSpeaker) => {
      const on = speaker.names.some((name) => speakerSelection.includes(name))
      setSpeakers(on ? speakerSelection.filter((name) => !speaker.names.includes(name)) : [...speakerSelection, ...speaker.names])
    },
    [setSpeakers, speakerSelection],
  )
  const clearSpeakers = useCallback(() => setSpeakers([]), [setSpeakers])
  const pickContribution = useCallback((speechKey: string) => applySearch({ interventie: speechKey, vorbitori: speakerSelection }), [applySearch, speakerSelection])

  // ── jumps: scroll and focus, in the browser only ─────────────────────────
  const [pendingFocus, setPendingFocus] = useState<number | undefined>(undefined)
  // A jump the reader asked for (a moment, a point) is pending: clearing the filter for it can bring the linked turn
  // back into view in the same commit, and that must not take the jump over.
  const userJump = useRef(false)
  const realignTimers = useRef<number[]>([])
  const clearRealign = useCallback(() => {
    for (const id of realignTimers.current) window.clearTimeout(id)
    realignTimers.current = []
  }, [])
  // Declared before the focus effect, so in a commit that both reveals the linked turn and lands a jump, it sees the
  // jump still pending.
  useEffect(() => {
    if (selectedPosition !== undefined && !userJump.current) setPendingFocus(selectedPosition)
  }, [selectedPosition])
  useEffect(() => {
    if (pendingFocus === undefined) return
    const node = document.getElementById(segmentDomId(pendingFocus))
    if (!node) {
      // A jump to a block the filter hides waits for the whole sitting to come back; any other miss is dropped.
      if (!filterActive) {
        userJump.current = false
        setPendingFocus(undefined)
      }
      return
    }
    // Instant, not smooth: a smooth scroll lays out every off-screen block it passes (`content-visibility`) and the
    // target drifts. The blocks around it replace their estimates only now, so it is aligned again as they settle.
    node.scrollIntoView({ block: 'start' })
    // Focus, not just scroll: a keyboard reader lands where a sighted reader is looking.
    node.focus({ preventScroll: true })
    // The re-aligns of an earlier jump are cancelled, so they never pull the page back to it.
    clearRealign()
    realignTimers.current = [50, 200, 500].map((delay) => window.setTimeout(() => node.isConnected && node.scrollIntoView({ block: 'start' }), delay))
    userJump.current = false
    setPendingFocus(undefined)
  }, [pendingFocus, visibleSegments, filterActive, clearRealign])
  // Leaving the page cancels any re-align still waiting.
  useEffect(() => clearRealign, [clearRealign])

  /** A jump to a block; one the filter hides first brings the whole sitting back. */
  const jumpTo = useCallback(
    (position: number) => {
      userJump.current = true
      if (filterActive && !visibleSegments.some((segment) => segment.position === position)) setSpeakers([])
      setPendingFocus(position)
    },
    [filterActive, visibleSegments, setSpeakers],
  )

  const day = useStenogramSittingDay({ sessionKey, session, speakers, hasPrintedPoints })

  return {
    sessionKey,
    transcript,
    session,
    segments,
    visibleSegments,
    speakers,
    speakerByName,
    chairs,
    speakerSelection,
    filterActive,
    isSpeakerOn,
    totalContributions,
    visibleContributions,
    moments,
    toc,
    hasPrintedPoints,
    selectedPosition,
    selectedHiddenByFilter: Boolean(selected) && !selectedVisible,
    unresolvedInterventie,
    day,
    jumpTo,
    toggleSpeaker,
    clearSpeakers,
    pickContribution,
  }
}

export type StenogramSittingModel = ReturnType<typeof useStenogramSitting>
