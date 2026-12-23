/** The rows of the new editor's panel: the names as the public list has them, with the place each row says. */
import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { queryOptions, useQuery } from '@tanstack/react-query'

import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { GROUP_IDENTITY_QUERY, groupIdentityVariables, parseGroupIdentities, type GroupIdentity } from '@/features/entity-groups/api/group-queries'
import { memberCuis, type GroupDraft } from '@/features/entity-groups/lib/group-draft'
import { countyOf } from '@/features/ngos/organization/model'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { EntitySearchNode } from '@/schemas/entities'

export type Place = { readonly isUat: boolean; readonly locality: string | null; readonly county: string | null }
export type PanelRow = { readonly cui: string; readonly name: string | null; readonly place: Place | null; readonly reading: boolean }
export type PanelMembers = { readonly rows: readonly PanelRow[]; readonly unknownCuis: readonly string[]; readonly retry: (() => void) | null }

const KIND = /^(?:municipiul|ora[sșş](?:ul)?|comuna)\s+/iu
const COUNTY_WIDE = /^jude[tțţ]ul\s/iu

/** „Primărie · Jud. Cluj" for a place's own institution, as the landing's search says it; „Cluj-Napoca · Jud. Cluj" for any other. */
export function placeText({ isUat, locality, county }: Place): string | null {
  const known = countyOf(county)
  const name = known?.name ?? (county === null ? null : formatEntityDisplayName(county, 'ro'))
  const countyLabel = name === null ? null : known?.code === 'B' ? name : t`Jud. ${name}`
  const town = locality === null || COUNTY_WIDE.test(locality) ? null : formatEntityDisplayName(locality.replace(KIND, ''), 'ro')
  return [isUat ? t`Primărie` : town === name ? null : town, countyLabel].filter(Boolean).join(' · ') || null
}

export const nodePlace = (node: EntitySearchNode): Place => ({ isUat: node.is_uat === true, locality: node.uat?.name ?? null, county: node.uat?.county_name ?? null })
const identityPlace = (identity: GroupIdentity): Place => ({ isUat: identity.isUat === true, locality: identity.localityName, county: identity.countyName })

/** Without the abort signal, which raises Vite's error overlay on the dev server; the real page keeps `groupIdentityQueryOptions`. */
const identitiesOptions = (cuis: readonly string[]) =>
  queryOptions({
    queryKey: ['development', 'group-editor', 'identities', cuis.join('-')],
    queryFn: async () => parseGroupIdentities(await graphqlQuery<unknown>(GROUP_IDENTITY_QUERY, groupIdentityVariables(cuis), { auth: 'none' })),
    enabled: cuis.length > 0,
    staleTime: 5 * 60_000,
  })

type Known = { readonly answer: readonly GroupIdentity[] | undefined; readonly byCui: ReadonlyMap<string, GroupIdentity> }

export function usePanelMembers(draft: GroupDraft, picked: ReadonlyMap<string, EntitySearchNode>): PanelMembers {
  const cuis = memberCuis(draft)
  const read = useQuery(identitiesOptions(cuis))
  const [known, setKnown] = useState<Known>({ answer: undefined, byCui: new Map() })
  if (read.data !== undefined && read.data !== known.answer) {
    setKnown({ answer: read.data, byCui: new Map([...known.byCui, ...read.data.map((identity) => [identity.cui, identity] as const)]) })
  }
  const answered = new Set(read.data?.map((identity) => identity.cui))
  const unknownCuis = read.data ? cuis.filter((cui) => !answered.has(cui)) : []
  const rows = draft.members
    .filter((member) => !unknownCuis.includes(member.cui))
    .map((member): PanelRow => {
      const identity = known.byCui.get(member.cui)
      const pick = picked.get(member.cui)
      const name = identity?.name ?? pick?.name ?? member.name
      return {
        cui: member.cui,
        name: name === null ? null : formatEntityDisplayName(name, 'ro'),
        place: identity ? identityPlace(identity) : pick ? nodePlace(pick) : null,
        reading: name === null && read.isPending,
      }
    })
  return { rows, unknownCuis, retry: read.isError && rows.some((row) => row.name === null) ? () => void read.refetch() : null }
}
