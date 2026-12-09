/**
 * The light read of one agenda's points, for the newest agenda opened on the list (`/parlament/agenda`, design B).
 *
 * The agenda's page reads every point with its documents and descriptions: 236 KB for the newest agenda (86 points,
 * 757 document links). The list shows its first debate points only, so it asks for them alone and without those
 * fields (server PR 1: `itemsFirst` 1–500, applied in SQL; out of range is an error, not a clamp; `itemKind` filters
 * in SQL too). The agenda's own counts (`itemCount`, `billCount`) stay whole.
 *
 * A second field of the same request (`flags`) reads three small fields of every point, so the counts under the
 * points ("in the whole agenda: urgent N, only if the report is filed M") and the number of debate points are counts
 * of the whole agenda, never of the few shown. Measured on dev, 9 Dec 2026: 2.9 KB + 4.5 KB for the 86 points of the
 * newest agenda.
 */
import { z } from 'zod'

export const AGENDA_POINTS_QUERY = /* GraphQL */ `
  query ParliamentAgendaPoints($agendaKey: ID!, $itemsFirst: Int!) {
    points: parliamentAgenda(agendaKey: $agendaKey, itemsFirst: $itemsFirst, itemKind: "debate") {
      agenda {
        agendaKey
        itemCount
      }
      items {
        agendaItemKey
        numberText
        itemKind
        billKey
        billLabel
        titleText
        lawCategory
        procedureUrgency
        debateReservation
      }
    }
    flags: parliamentAgenda(agendaKey: $agendaKey) {
      items {
        itemKind
        procedureUrgency
        debateReservation
      }
    }
  }
`

const rawPoint = z.object({
  agendaItemKey: z.string(),
  numberText: z.string().nullish(),
  itemKind: z.string(),
  billKey: z.string().nullish(),
  billLabel: z.string().nullish(),
  titleText: z.string().nullish(),
  lawCategory: z.string().nullish(),
  procedureUrgency: z.boolean(),
  debateReservation: z.boolean(),
})

const rawFlag = z.object({
  itemKind: z.string(),
  procedureUrgency: z.boolean(),
  debateReservation: z.boolean(),
})

export const agendaPointsResponseSchema = z.object({
  points: z
    .object({
      agenda: z.object({ agendaKey: z.string(), itemCount: z.number() }),
      items: z.array(rawPoint).nullish(),
    })
    .nullish(),
  flags: z.object({ items: z.array(rawFlag).nullish() }).nullish(),
})

export type RawAgendaPointsResponse = z.infer<typeof agendaPointsResponseSchema>
