import type { LegalActParliament } from '@/schemas/legal-act-parliament'
import { isLegalMockEnabled } from '../lib/mock-mode'
import { fetchLegalActParliamentLive } from './legal-act-parliament-api.live'

/** Mock mode only in the development server and the tests: in production this is the constant `false`. */
const FIXTURE_BUILD = import.meta.env.DEV || import.meta.env.MODE === 'test'

/** A law's bills and final votes; null when no bill is linked. Mock mode has none: the row is then not drawn. */
export async function fetchLegalActParliament(actId: string, signal?: AbortSignal): Promise<LegalActParliament | null> {
  if (FIXTURE_BUILD && isLegalMockEnabled()) return null
  return fetchLegalActParliamentLive(actId, signal)
}
