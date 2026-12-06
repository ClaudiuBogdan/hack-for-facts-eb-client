/**
 * What kind of organization a PNRR beneficiary's CUI is, from the CUI identity hub (`organizationLabels`): the
 * „Verifică entitatea" box offers our own pages for that kind (owner, 6 Dec 2026). The hub's kind is descriptive, so
 * it chooses which pages to offer, never whether the beneficiary counts as public.
 */
import { graphqlQuery } from '@/lib/graphql/graphql-client'

export type PnrrEntityKind = 'public_entity' | 'company' | 'ngo'

const QUERY = `query PnrrEntityKind($cuis: [String!]!) {
  organizationLabels(cuis: $cuis) { kind status }
}`

type Answer = { readonly organizationLabels?: readonly { readonly kind?: string | null; readonly status?: string }[] }

/** The kind, or `null` when the hub does not know the CUI or names another kind. */
export async function fetchPnrrEntityKind(cui: string, signal?: AbortSignal): Promise<PnrrEntityKind | null> {
  const answer = await graphqlQuery<Answer>(QUERY, { cuis: [cui] }, { operationName: 'PnrrEntityKind', signal, auth: 'none' })
  const kind = answer.organizationLabels?.[0]?.kind
  return kind === 'public_entity' || kind === 'company' || kind === 'ngo' ? kind : null
}
