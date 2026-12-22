/**
 * The group editor's search: the main search finds the institutions, the public list says which of them can be in a group
 * and where they are (the search spells its counties in several ways). When the main search cannot answer, the shared
 * field's own search is asked instead. Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 */
import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'
import { searchEntitiesLive } from '@/features/entity-search/api/entity-search-api.live'
import { searchEntities } from '@/lib/api/entities'
import { graphqlQuery, isAbortError } from '@/lib/graphql/graphql-client'
import type { EntitySearchNode } from '@/schemas/entities'
import { GROUP_IDENTITY_QUERY, groupIdentityVariables, parseGroupIdentities, splitMembers, type GroupIdentity } from './group-queries'

/** The codes the main search found, in its order, each once; null when it cannot answer. */
async function foundCuis(term: string, limit: number, signal: AbortSignal | undefined): Promise<readonly string[] | null> {
  try {
    const { degraded, hits } = await searchEntitiesLive({ q: term, docTypes: ['organization'], limit }, signal)
    // An organisation's code is its first identifier.
    return degraded ? null : [...new Set(hits.flatMap((hit) => canonicalEntityCui(hit.identifiers[0] ?? '') ?? []))]
  } catch (error) {
    if (isAbortError(error)) throw error
    return null
  }
}

/** A result row prints the locality and the county together: without one of them it shows no place. */
const toSearchNode = ({ cui, name, isUat, localityName, countyName }: GroupIdentity): EntitySearchNode => ({
  cui,
  name,
  is_uat: isUat,
  uat: localityName === null || countyName === null ? null : { name: localityName, county_name: countyName },
})

export async function searchGroupInstitutions(term: string, limit: number, signal?: AbortSignal): Promise<EntitySearchNode[]> {
  const cuis = await foundCuis(term, limit, signal)
  signal?.throwIfAborted()
  if (cuis === null) return searchEntities(term, limit)
  if (cuis.length === 0) return []
  const identities = parseGroupIdentities(await graphqlQuery<unknown>(GROUP_IDENTITY_QUERY, groupIdentityVariables(cuis), { signal, auth: 'none' }))
  return splitMembers(identities, cuis).members.map(toSearchNode)
}
