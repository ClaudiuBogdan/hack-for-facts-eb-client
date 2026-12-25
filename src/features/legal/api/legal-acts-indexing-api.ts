import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { isLegalMockEnabled } from '../lib/mock-mode'
import { legalActAccess } from '../seo/legal-act-access'

/** Fixtures only in the development server and the tests; production builds read the API. */
const FIXTURE_BUILD = import.meta.env.DEV || import.meta.env.MODE === 'test'

const query = (count: number): string => {
  const aliases = Array.from({ length: count }, (_, i) => i)
  return /* GraphQL */ `
  query LegislationActsIndexing(${aliases.map((i) => `$a${i}: BigInt`).join(', ')}) {
${aliases.map((i) => `    a${i}: legalAct(actId: $a${i}) { indexing indexingReason }`).join('\n')}
  }
`
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/**
 * The acts of a short list whose pages are in search, by the act page's own rule (`legalActAccess`): one aliased request
 * for the list, not one per act. An act the API does not have, and a signal the rule does not know, are left out; so is
 * every act in mock mode, as on the act page.
 */
export async function fetchIndexedActs(actIds: readonly string[], signal?: AbortSignal): Promise<ReadonlySet<string>> {
  if (actIds.length === 0 || (FIXTURE_BUILD && isLegalMockEnabled())) return new Set()
  const variables = Object.fromEntries(actIds.map((actId, i) => [`a${i}`, actId]))
  const data = await graphqlQuery<Record<string, { readonly indexing?: unknown; readonly indexingReason?: unknown } | null>>(query(actIds.length), variables, {
    operationName: 'legislationActsIndexing',
    auth: 'none',
    signal,
  })
  return new Set(
    actIds.filter((_, i) => {
      const act = data[`a${i}`]
      return act ? legalActAccess({ indexing: text(act.indexing), indexingReason: text(act.indexingReason), subject: null }).indexable : false
    }),
  )
}
