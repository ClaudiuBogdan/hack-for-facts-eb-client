/**
 * What the editor reads: the names and counties of the codes that did not come from a search pick. One read per pasted
 * list, so adding one never blanks the names shown.
 */
import { queryOptions, useQueries } from '@tanstack/react-query'
import { z } from 'zod'

import { groupIdentityVariables } from '@/features/entity-groups/api/group-queries'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { GroupDraft } from './group-editor.state'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

const MEMBERS_QUERY = /* GraphQL */ `
  query GroupEditorMembers($filter: ReferencePublicEntityFilter!, $limit: Int!) {
    referencePublicEntities(filter: $filter, first: $limit) {
      edges {
        node {
          cui
          name
          territory {
            countyName
          }
        }
      }
    }
  }
`
const MembersResponseSchema = z.object({
  referencePublicEntities: z.object({
    edges: z.array(z.object({ node: z.object({ cui: z.string(), name: z.string(), territory: z.object({ countyName: z.string().nullish() }).nullish() }) })),
  }),
})

/**
 * Prototype only, in place of `groupIdentityQueryOptions`: that read has no county, and it takes the query's abort signal,
 * which on the dev server raises Vite's error overlay over the page (as `entity-group.data.ts` says).
 */
const membersQueryOptions = (cuis: readonly string[]) =>
  queryOptions({
    queryKey: ['development', 'group-editor', 'members', cuis.join('-')],
    queryFn: async () => {
      const answer = MembersResponseSchema.parse(await graphqlQuery<unknown>(MEMBERS_QUERY, groupIdentityVariables(cuis), { auth: 'none' }))
      return answer.referencePublicEntities.edges.map(({ node }) => ({ cui: node.cui, name: node.name, county: node.territory?.countyName ?? null }))
    },
    staleTime: 5 * 60_000,
  })

export type EditorRow = {
  readonly cui: string
  /** Null while it is read, or when the read failed. */
  readonly name: string | null
  readonly county: string | null
  readonly reading: boolean
}

export type EditorMembers = {
  /** The draft's institutions, newest first, without the codes known to be no public institution. */
  readonly rows: readonly EditorRow[]
  readonly unknownCuis: readonly string[]
  /** Set when a names read failed: the codes stay in the group, and the reader may ask again. */
  readonly retry: (() => void) | null
}

export function useEditorMembers(draft: GroupDraft): EditorMembers {
  // Every list has between one and `MAX_GROUP_MEMBERS` codes (`addCodes`), as the reads ask.
  const reads = useQueries({ queries: draft.asked.map((cuis) => membersQueryOptions(cuis)) })
  const known = new Map(reads.flatMap((read) => (read.data ?? []).map((entry) => [entry.cui, entry] as const)))

  const rows: EditorRow[] = []
  const unknownCuis: string[] = []
  for (const member of draft.members) {
    const name = member.name ?? known.get(member.cui)?.name ?? null
    const read = name === null ? reads[draft.asked.findIndex((cuis) => cuis.includes(member.cui))] : undefined
    // The read answered without this code: it is no public institution.
    if (read?.isSuccess) unknownCuis.push(member.cui)
    else rows.push({ cui: member.cui, name, county: member.county ?? known.get(member.cui)?.county ?? null, reading: read?.isPending ?? false })
  }
  const failed = reads.filter((read) => read.isError)
  return { rows, unknownCuis, retry: failed.length === 0 ? null : () => failed.forEach((read) => void read.refetch()) }
}
