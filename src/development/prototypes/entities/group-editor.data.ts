/**
 * What the editor reads: the names of the codes that did not come from a search pick (`groupIdentityQueryOptions`, the
 * group page's own read) and their counties. One read per pasted list, so adding one never blanks the names shown.
 */
import { queryOptions, useQueries } from '@tanstack/react-query'
import { z } from 'zod'

import { groupIdentityQueryOptions, groupIdentityVariables } from '@/features/entity-groups/api/group-queries'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { GroupDraft } from './group-editor.state'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

const COUNTY_QUERY = /* GraphQL */ `
  query GroupEditorCounties($filter: ReferencePublicEntityFilter!, $limit: Int!) {
    referencePublicEntities(filter: $filter, first: $limit) {
      edges {
        node {
          cui
          territory {
            countyName
          }
        }
      }
    }
  }
`
const CountyResponseSchema = z.object({
  referencePublicEntities: z.object({ edges: z.array(z.object({ node: z.object({ cui: z.string(), territory: z.object({ countyName: z.string().nullish() }).nullish() }) })) }),
})

/** Prototype only: the identity read has no county (a search pick has one). In the real editor it is one more field of that read. */
const countyQueryOptions = (cuis: readonly string[]) =>
  queryOptions({
    queryKey: ['development', 'group-editor', 'counties', cuis.join('-')],
    queryFn: async () => {
      const answer = CountyResponseSchema.parse(await graphqlQuery<unknown>(COUNTY_QUERY, groupIdentityVariables(cuis), { auth: 'none' }))
      return answer.referencePublicEntities.edges.map(({ node }) => ({ cui: node.cui, county: node.territory?.countyName ?? null }))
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
  const names = useQueries({ queries: draft.asked.map((cuis) => groupIdentityQueryOptions(cuis)) })
  const places = useQueries({ queries: draft.asked.map((cuis) => countyQueryOptions(cuis)) })
  const readName = new Map(names.flatMap((read) => (read.data ?? []).map(({ cui, name }) => [cui, name] as const)))
  const readCounty = new Map(places.flatMap((read) => (read.data ?? []).map(({ cui, county }) => [cui, county] as const)))

  const rows: EditorRow[] = []
  const unknownCuis: string[] = []
  for (const member of draft.members) {
    const name = member.name ?? readName.get(member.cui) ?? null
    const read = name === null ? names[draft.asked.findIndex((cuis) => cuis.includes(member.cui))] : undefined
    // The read answered without this code: it is no public institution.
    if (read?.isSuccess) unknownCuis.push(member.cui)
    else rows.push({ cui: member.cui, name, county: member.county ?? readCounty.get(member.cui) ?? null, reading: read?.isPending ?? false })
  }
  const failed = names.filter((read) => read.isError)
  return { rows, unknownCuis, retry: failed.length === 0 ? null : () => failed.forEach((read) => void read.refetch()) }
}
