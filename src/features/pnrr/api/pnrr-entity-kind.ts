/**
 * What kind of organization a PNRR beneficiary's CUI is, from the CUI identity hub (`organizationLabels`): the
 * „Verifică entitatea" box offers our own pages for that kind (owner, 6 Dec 2026). The hub's kind is descriptive, so
 * it chooses which pages to offer, never whether the beneficiary counts as public. The public institutions list
 * corrects it (owner, 22 Dec 2026): the hub calls many town halls an NGO, and the NGO page holds none of them. A
 * company stays one: the few on that list, mostly state enterprises, have a company page and rarely a budget. An NGO is
 * one only with an NGO page: the hub names more of them than the page holds.
 */
import { graphqlQuery } from '@/lib/graphql/graphql-client'

export type PnrrEntityKind = 'public_entity' | 'company' | 'ngo'

const QUERY = `query PnrrEntityKind($cui: CUI!, $cuis: [String!]!) {
  entity(cui: $cui) { reference { cui } }
  organizationLabels(cuis: $cuis) { kind status }
}`

/** Its own request, for an NGO alone: a failure leaves out that link and no other kind's. */
const NGO_PAGE_QUERY = `query PnrrNgoPage($cui: CUI!) { ngoOrganizationProfile(cui: $cui) { cui } }`

type Answer = {
  readonly entity?: { readonly reference?: object | null } | null
  readonly organizationLabels?: readonly { readonly kind?: string | null; readonly status?: string }[]
}

/** The kind, or `null` when the CUI is on no list and the hub does not know it, names another kind or an NGO without a page. */
export async function fetchPnrrEntityKind(cui: string, signal?: AbortSignal): Promise<PnrrEntityKind | null> {
  const answer = await graphqlQuery<Answer>(QUERY, { cui, cuis: [cui] }, { operationName: 'PnrrEntityKind', signal, auth: 'none' })
  const kind = answer.organizationLabels?.[0]?.kind
  if (kind === 'company') return kind
  if (answer.entity?.reference) return 'public_entity'
  if (kind !== 'ngo') return kind === 'public_entity' ? kind : null
  const page = await graphqlQuery<{ readonly ngoOrganizationProfile?: object | null }>(NGO_PAGE_QUERY, { cui }, { operationName: 'PnrrNgoPage', signal, auth: 'none' })
  return page.ngoOrganizationProfile ? kind : null
}
