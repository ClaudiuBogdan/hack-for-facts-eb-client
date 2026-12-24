import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { LegalActAccessRead } from '../seo/legal-act-access'
import { isLegalMockEnabled } from '../lib/mock-mode'

/** Fixtures only in the development server and the tests; production builds read the API. */
const FIXTURE_BUILD = import.meta.env.DEV || import.meta.env.MODE === 'test'

const ACT_ACCESS_QUERY = /* GraphQL */ `
  query LegalActAccess($actId: BigInt) {
    legalAct(actId: $actId) {
      indexing
      indexingReason
      canonical {
        subject
      }
    }
  }
`

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/**
 * The act's access signal (legislation-plan.md §12); null for an act the API does not have, and in mock mode. Fails when it
 * cannot be read: the GraphQL client throws on any error entry (the server nulls the field and says why).
 */
export async function readLegalActAccess(actId: string, signal?: AbortSignal): Promise<LegalActAccessRead | null> {
  if (FIXTURE_BUILD && isLegalMockEnabled()) return null
  const data = await graphqlQuery<{ legalAct?: { indexing?: unknown; indexingReason?: unknown; canonical?: { subject?: unknown } | null } | null }>(
    ACT_ACCESS_QUERY,
    { actId },
    { operationName: 'legalActAccess', auth: 'none', signal },
  )
  const act = data.legalAct
  if (!act) return null
  return { indexing: text(act.indexing), indexingReason: text(act.indexingReason), subject: text(act.canonical?.subject) }
}

/**
 * The signal for the page, read on its own beside the page's act read: a signal that cannot be read must never fail the
 * page. Any failure (an error entry, an API from before the fields, the network) is no signal (null), which
 * `legalActAccess` reads as closed.
 */
export async function fetchLegalActAccess(actId: string, signal?: AbortSignal): Promise<LegalActAccessRead | null> {
  return readLegalActAccess(actId, signal).catch(() => null)
}
