/**
 * The reads of the Parlamentari list (`/parlament/grupuri`, 9 Dec 2026): the current seats for the hemicycle with
 * names, the constituencies for the county control, and a page of mandates. Server PR 1 serves the first two
 * (`parliamentSeats`, `parliamentConstituencies`); the members filter takes the per-chamber group id and the folded
 * constituency name as they are, so the list sends the address's values with no lookup first.
 *
 * Server typedefs (read-only reference): hack-for-facts-eb-server/src/modules/parliament/shell/graphql/typedefs.ts
 */
import { z } from 'zod'

/** Every current seat of the legislature, both chambers, in one read (unpaged on purpose; owner, 9 Dec 2026). */
export const PARLIAMENT_SEATS_QUERY = /* GraphQL */ `
  query ParliamentSeats($legislature: String) {
    parliamentSeats(legislature: $legislature) {
      mandateKey
      chamber
      fullName
      groupId
      groupName
      constituencyName
    }
  }
`

export const PARLIAMENT_CONSTITUENCIES_QUERY = /* GraphQL */ `
  query ParliamentConstituencies($legislature: String) {
    parliamentConstituencies(legislature: $legislature) {
      name
      chamber
      seats
      mandates
    }
  }
`

/** One page of mandates: what a row prints, no more (no birth date). */
export const PARLIAMENT_MEMBERS_LIST_QUERY = /* GraphQL */ `
  query ParliamentMembersList($filter: ParliamentMembersFilter, $page: Int, $pageSize: Int) {
    parliamentMembers(filter: $filter, page: $page, pageSize: $pageSize) {
      total
      totalEstimated
      members {
        mandateKey
        chamber
        fullName
        groupName
        constituencyName
        isCurrent
      }
    }
  }
`

const rawSeatSchema = z.object({
  mandateKey: z.string(),
  chamber: z.string().nullable(),
  fullName: z.string().nullable(),
  groupId: z.string().nullable(),
  groupName: z.string().nullable(),
  constituencyName: z.string().nullable(),
})
export type RawParliamentSeatRow = z.infer<typeof rawSeatSchema>

export const parliamentSeatsResponseSchema = z.object({
  parliamentSeats: z.array(rawSeatSchema).nullable(),
})

const rawConstituencySchema = z.object({
  name: z.string(),
  chamber: z.string().nullable(),
  seats: z.number(),
  mandates: z.number(),
})

export const parliamentConstituenciesResponseSchema = z.object({
  parliamentConstituencies: z.array(rawConstituencySchema).nullable(),
})

const rawMembersListRowSchema = z.object({
  mandateKey: z.string(),
  chamber: z.string().nullable(),
  fullName: z.string().nullable(),
  groupName: z.string().nullable(),
  constituencyName: z.string().nullable(),
  isCurrent: z.boolean(),
})
export type RawParliamentMembersListRow = z.infer<typeof rawMembersListRowSchema>

export const parliamentMembersListResponseSchema = z.object({
  parliamentMembers: z.object({
    total: z.number(),
    totalEstimated: z.boolean(),
    members: z.array(rawMembersListRowSchema),
  }),
})
