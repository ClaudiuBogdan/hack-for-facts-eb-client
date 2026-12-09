import { z } from 'zod'

/**
 * The Comisii list's read (server PR 1, live on dev and prod since 9 Dec 2026): `parliamentCommittees` with a name
 * search (`q`: words of the name, diacritic-insensitive, every word required), an order (`NAME`, or
 * `LEGISLATURE_DESC` for the whole directory, latest legislature first) and a page of up to 1000 rows, so the whole
 * directory (702 rows) is one request.
 *
 * `legislature` is left out to mean every legislature: the server answers `legislature: null` with no rows.
 */
export const PARLIAMENT_COMMITTEES_LIST_QUERY = /* GraphQL */ `
  query ParliamentCommitteesList(
    $chamber: String
    $legislature: String
    $q: String
    $sort: ParliamentCommitteeSort
    $first: Int
  ) {
    parliamentCommittees(chamber: $chamber, legislature: $legislature, q: $q, sort: $sort, first: $first) {
      edges {
        node {
          committeeKey
          chamber
          name
          legislature
          committeeType
          sourceUrl
        }
      }
      pageInfo {
        hasNextPage
      }
    }
  }
`

const rawNodeSchema = z.object({
  committeeKey: z.string(),
  chamber: z.string(),
  name: z.string(),
  legislature: z.string().nullable(),
  committeeType: z.string().nullable(),
  sourceUrl: z.string(),
})

export const parliamentCommitteesListResponseSchema = z.object({
  // Nullable in the SDL: the server answers null on an internal error. That is a failed read, never an empty list.
  parliamentCommittees: z
    .object({
      edges: z.array(z.object({ node: rawNodeSchema })),
      pageInfo: z.object({ hasNextPage: z.boolean() }),
    })
    .nullable(),
})
