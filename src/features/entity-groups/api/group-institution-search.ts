/**
 * The group editor's search: the main search finds the institutions, the public list says which of them can be in a group
 * and where they are (the search spells its counties in several ways). When the main search cannot answer, the shared
 * field's own search is asked instead. Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 */
import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'
import { searchEntitiesLive } from '@/features/entity-search/api/entity-search-api.live'
import { searchEntities } from '@/lib/api/entities'
import { graphqlQuery, GraphQLRequestError, isAbortError } from '@/lib/graphql/graphql-client'
import { createLogger } from '@/lib/logger'
import { holdsValidCnp } from '@/lib/privacy/cnp'
import { errorName, withDeadline } from '@/lib/ssr/deadline-signal'
import type { EntitySearchNode } from '@/schemas/entities'
import { GROUP_IDENTITY_QUERY, groupIdentityVariables, parseGroupIdentities, splitMembers, type GroupIdentity } from './group-queries'

const logger = createLogger('group-institution-search')

/** The whole search takes 0.1–0.25 s (dev API, 22 Dec 2026): after 3 s the main search is down for a reader who waits. */
const MAIN_SEARCH_DEADLINE_MS = 3_000

/** The codes the main search found, in its order, each once; null when it cannot answer, or not in time. */
async function foundCuis(term: string, limit: number, signal: AbortSignal | undefined): Promise<readonly string[] | null> {
  try {
    const { degraded, hits } = await searchEntitiesLive({ q: term, docTypes: ['organization'], limit }, withDeadline(signal, MAIN_SEARCH_DEADLINE_MS))
    // An organisation's code is its first identifier.
    return degraded ? null : [...new Set(hits.flatMap((hit) => canonicalEntityCui(hit.identifiers[0] ?? '') ?? []))]
  } catch (error) {
    if (isAbortError(error)) throw error
    // The transport reports its own failures; any other (an answer that cannot be read) is reported only here.
    const level = error instanceof GraphQLRequestError ? 'info' : 'warn'
    // The name only: an error's message may repeat what the reader typed.
    logger[level]('The main search did not answer; the shared search is asked', { error: errorName(error) })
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
  // A personal code never leaves the browser. The picker does not ask with one either: there it would stay in the query's key.
  if (holdsValidCnp(term)) return []
  // „RO4305857" finds nothing in either search: a code is asked for as the lists spell it.
  const query = canonicalEntityCui(term) ?? term
  const cuis = await foundCuis(query, limit, signal)
  signal?.throwIfAborted()
  if (cuis === null) {
    const nodes = await searchEntities(query, limit)
    // It takes no signal: an answer nobody waits for is still an abort.
    signal?.throwIfAborted()
    return nodes
  }
  if (cuis.length === 0) return []
  const identities = parseGroupIdentities(await graphqlQuery<unknown>(GROUP_IDENTITY_QUERY, groupIdentityVariables(cuis), { signal, auth: 'none' }))
  return splitMembers(identities, cuis).members.map(toSearchNode)
}
