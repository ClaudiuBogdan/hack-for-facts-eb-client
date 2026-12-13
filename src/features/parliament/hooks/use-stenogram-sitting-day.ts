import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ParliamentStenogramSession, ParliamentVoteSummary } from '@/schemas/parliament'
import type { AgendaPoints } from '../api/parliament-agenda-points-api'
import { LATEST_LEGISLATURE } from '../api/graphql/parliament-translate'
import { dayVotesFigure, dayVotesShown, plannedAgendaFor, rosterChambersFor, voteChamberOf, type PlannedAgenda, type SittingSpeaker } from '../lib/stenogram-sitting-model'
import { parliamentAgendaPointsQuery, parliamentAgendasQuery, parliamentVotesQuery } from './parliament-hub-queries'
import { useParliamentChamberComposition } from './use-parliament-data'

/** The day's votes the card lists; the rest are one link away, on the votes register. */
const VOTES_OF_THE_DAY = 50

export type SittingDayRead = {
  /** Mandate key → the group in today's roster (never the group on the sitting's day). */
  readonly groupOf: ReadonlyMap<string, string>
  /** A roster is being read: the speakers' group lines keep their room. */
  readonly groupsPending: boolean
  /** A roster read failed: the speakers carry no group, and the page does not give a reason it does not know. */
  readonly groupsError: boolean
  readonly plannedAgenda: PlannedAgenda | undefined
  readonly agendaPending: boolean
  /** The plan's read failed: told apart from „no plan published", with a retry. */
  readonly agendaError: boolean
  readonly agendaPoints: AgendaPoints | null | undefined
  /** The plan's points failed to read: a retry, never an endless skeleton. */
  readonly agendaPointsError: boolean
  readonly retryAgenda: () => void
  readonly voteChamber: 'camera' | 'senat' | 'comun' | undefined
  readonly votes: {
    readonly enabled: boolean
    readonly isPending: boolean
    readonly isError: boolean
    readonly list: readonly ParliamentVoteSummary[]
    /**
     * The page holds every vote of the day: only then is the list put in the order they were held. Otherwise the rows
     * are the register's own first page, which is not „the day's first votes".
     */
    readonly complete: boolean
    /** The figure in the head: counted, not estimated, and not zero. */
    readonly figure: number | undefined
    readonly retry: () => void
  }
}

/**
 * The sitting page's reads beyond the transcript: the rosters (for the speakers' groups), the Chamber's published plan
 * for the day and its points, and the same day's votes. All of them run in the browser only — the server's render
 * carries the transcript, and these fill in after it without moving the head: each has a reserved place or a quiet
 * pending state. Each is labelled where it is shown for what its join is: today's group; the plan, not the debate;
 * the same day and chamber, not this sitting.
 */
export function useStenogramSittingDay({
  sessionKey,
  session,
  speakers,
  hasPrintedPoints,
}: {
  readonly sessionKey: string
  readonly session: ParliamentStenogramSession | undefined
  readonly speakers: readonly SittingSpeaker[]
  /** The transcript prints its own agenda headings: the card shows those, so the plan is not read at all. */
  readonly hasPrintedPoints: boolean
}): SittingDayRead {
  const chambers = useMemo(() => rosterChambersFor({ chamber: session?.chamber, speakers, legislature: LATEST_LEGISLATURE }), [session?.chamber, speakers])
  const camera = useParliamentChamberComposition('camera', {}, { enabled: chambers.includes('camera') })
  const senat = useParliamentChamberComposition('senat', {}, { enabled: chambers.includes('senat') })
  const groupOf = useMemo(() => {
    const map = new Map<string, string>()
    for (const composition of [chambers.includes('camera') ? camera.data : undefined, chambers.includes('senat') ? senat.data : undefined]) {
      for (const seat of composition?.seats ?? []) if (seat.memberId && seat.groupName) map.set(seat.memberId, seat.groupName)
    }
    return map
  }, [chambers, camera.data, senat.data])
  const groupsPending = (chambers.includes('camera') && camera.isPending) || (chambers.includes('senat') && senat.isPending)
  const groupsError = (chambers.includes('camera') && camera.isError) || (chambers.includes('senat') && senat.isError)

  const date = session?.sessionDate
  const joint = session?.chamber === 'comun'
  const agendasEnabled = (joint || session?.chamber === 'camera_deputatilor') && Boolean(date) && !hasPrintedPoints
  const agendas = useQuery({ ...parliamentAgendasQuery(1, { sittingFrom: date ?? '', sittingTo: date ?? '' }), enabled: agendasEnabled })
  const plannedAgenda = useMemo(() => plannedAgendaFor({ agendas: agendasEnabled ? agendas.data?.agendas : undefined, date, sessionKey, joint }), [agendasEnabled, agendas.data, date, sessionKey, joint])
  const points = useQuery({ ...parliamentAgendaPointsQuery(plannedAgenda?.agendaKey ?? ''), enabled: Boolean(plannedAgenda) })

  const voteChamber = voteChamberOf(session?.chamber)
  const votesEnabled = Boolean(voteChamber && date)
  const votesRead = useQuery({ ...parliamentVotesQuery({ chamber: voteChamber, from: date, to: date, pageSize: VOTES_OF_THE_DAY }), enabled: votesEnabled })
  const shownVotes = useMemo(() => dayVotesShown(votesRead.data), [votesRead.data])

  return {
    groupOf,
    groupsPending,
    plannedAgenda,
    groupsError,
    agendaPending: agendasEnabled && agendas.isPending,
    agendaError: agendasEnabled && agendas.isError,
    agendaPoints: points.data,
    agendaPointsError: points.isError,
    retryAgenda: () => void (agendas.isError ? agendas.refetch() : points.refetch()),
    voteChamber,
    votes: {
      enabled: votesEnabled,
      isPending: votesEnabled && votesRead.isPending,
      isError: votesRead.isError,
      list: shownVotes.list,
      complete: shownVotes.complete,
      figure: dayVotesFigure(votesRead.data),
      retry: () => void votesRead.refetch(),
    },
  }
}
