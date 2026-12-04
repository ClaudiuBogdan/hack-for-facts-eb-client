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
 * The act's access signal (legislation-plan.md §12), read on its own beside the page's act read: the GraphQL client
 * throws on any error entry, and a signal that cannot be read must never fail the page. Any failure — an error entry
 * (the server nulls the field and says why), an API from before the fields, a missing act, the network — is no
 * signal (null), which `legalActAccess` reads as closed. Mock mode has no signal either.
 */
export async function fetchLegalActAccess(actId: string, signal?: AbortSignal): Promise<LegalActAccessRead | null> {
  if (FIXTURE_BUILD && isLegalMockEnabled()) return null
  try {
    const data = await graphqlQuery<{ legalAct?: { indexing?: unknown; indexingReason?: unknown; canonical?: { subject?: unknown } | null } | null }>(
      ACT_ACCESS_QUERY,
      { actId },
      { operationName: 'legalActAccess', auth: 'none', signal },
    )
    const act = data.legalAct
    if (!act) return null
    return { indexing: text(act.indexing), indexingReason: text(act.indexingReason), subject: text(act.canonical?.subject) }
  } catch {
    return null
  }
}
