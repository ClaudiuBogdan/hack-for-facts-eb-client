/**
 * The newest agenda's first debate points, for the list page (`/parlament/agenda`): the light read
 * (`ParliamentAgendaPoints`), never the agenda page's read with its documents. Mock mode answers from the agenda
 * fixtures, loaded on demand as the facade loads them.
 *
 * Resolves `null` for an unknown key, as the agenda's own read does.
 */
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { isParliamentMockEnabled } from '../lib/mock-mode'
import { AGENDA_POINTS_QUERY, agendaPointsResponseSchema } from './graphql/parliament-agenda-points-query'
import { serverReadSignal } from './server-read-deadline'

/** One point as the list shows it: its number, the bill it names (a link when we hold the bill), its title, two flags. */
export interface AgendaPoint {
  readonly agendaItemKey: string
  readonly numberText?: string
  readonly billKey?: string
  readonly billLabel?: string
  readonly titleText?: string
  readonly lawCategory?: string
  readonly procedureUrgency: boolean
  readonly debateReservation: boolean
}

export interface AgendaPoints {
  readonly agendaKey: string
  /** Every point of the agenda, administrative ones included. */
  readonly itemCount: number
  /** The first debate points, in the source's order. */
  readonly points: readonly AgendaPoint[]
  /** Counts over the whole agenda, never over the points shown. */
  readonly debateCount: number
  readonly urgentCount: number
  readonly reservedCount: number
}

/** Points the list shows at most: six from `sm`, four on a phone. */
export const AGENDA_POINTS_FIRST = 6

const opt = (value: string | null | undefined): string | undefined => (value === null || value === undefined || value === '' ? undefined : value)

type FlaggedPoint = { readonly itemKind: string; readonly procedureUrgency: boolean; readonly debateReservation: boolean }

/** The light read's answer as the list reads it (pure, for the live read, the mock and the tests). */
export function mapAgendaPoints(input: {
  readonly agendaKey: string
  readonly itemCount: number
  readonly points: readonly {
    readonly agendaItemKey: string
    readonly numberText?: string | null
    readonly billKey?: string | null
    readonly billLabel?: string | null
    readonly titleText?: string | null
    readonly lawCategory?: string | null
    readonly procedureUrgency: boolean
    readonly debateReservation: boolean
  }[]
  readonly all: readonly FlaggedPoint[]
}): AgendaPoints {
  return {
    agendaKey: input.agendaKey,
    itemCount: input.itemCount,
    points: input.points.map((point) => ({
      agendaItemKey: point.agendaItemKey,
      numberText: opt(point.numberText),
      billKey: opt(point.billKey),
      billLabel: opt(point.billLabel),
      titleText: opt(point.titleText),
      lawCategory: opt(point.lawCategory),
      procedureUrgency: point.procedureUrgency,
      debateReservation: point.debateReservation,
    })),
    debateCount: input.all.filter((point) => point.itemKind === 'debate').length,
    urgentCount: input.all.filter((point) => point.procedureUrgency).length,
    reservedCount: input.all.filter((point) => point.debateReservation).length,
  }
}

async function fetchAgendaPointsLive(agendaKey: string): Promise<AgendaPoints | null> {
  const data = await graphqlQuery<unknown>(
    AGENDA_POINTS_QUERY,
    { agendaKey, itemsFirst: AGENDA_POINTS_FIRST },
    { operationName: 'ParliamentAgendaPoints', signal: serverReadSignal() },
  )
  const parsed = agendaPointsResponseSchema.parse(data)
  if (!parsed.points) return null
  return mapAgendaPoints({
    agendaKey: parsed.points.agenda.agendaKey,
    itemCount: parsed.points.agenda.itemCount,
    points: parsed.points.items ?? [],
    all: parsed.flags?.items ?? [],
  })
}

async function fetchAgendaPointsMock(agendaKey: string): Promise<AgendaPoints | null> {
  const { fetchParliamentAgendaMock } = await import('./parliament-agenda-api.mock')
  const detail = await fetchParliamentAgendaMock(agendaKey)
  if (!detail) return null
  return mapAgendaPoints({
    agendaKey: detail.agenda.agendaKey,
    itemCount: detail.agenda.itemCount,
    points: detail.items.filter((item) => item.itemKind === 'debate').slice(0, AGENDA_POINTS_FIRST),
    all: detail.items,
  })
}

export function fetchAgendaPoints(agendaKey: string): Promise<AgendaPoints | null> {
  return isParliamentMockEnabled() ? fetchAgendaPointsMock(agendaKey) : fetchAgendaPointsLive(agendaKey)
}
