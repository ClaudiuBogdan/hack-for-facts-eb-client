import type { PeriodChoice } from '../lib/profile-period'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { refusesCode } from '../lib/refused-code'
import { BUYER_LARGEST_RECORDS } from '../hooks/use-procurement-buyer'
import type { BuyerProfile, BuyerRecords } from '../lib/buyer-model'
import { fetchProcurementBuyer, fetchProcurementBuyerRecords } from './procurement-buyer-api'

/**
 * A buyer page's server reads, for the route loader only.
 *
 * The profile takes four requests side by side and a follow-up on two of
 * them (~1.0–1.3 s against the API), the records one more beside them. Both
 * carry direct purchases, so both are read on every render: D6 (root, 19 November 2026): direct-purchase reads are never kept in the server process. The API is the one enforcer, and the only windows are the CDN's ten minutes and the open-tab bound (design §24.4).
 * Each read has its own deadline, not the request's signal: it is
 * shared across requests. A read past its deadline fails as a read; the page
 * reads it again in the browser and the render goes out `no-store`.
 */

const SSR_DEADLINE_MS = 6_000

const deadline = () => withDeadline(undefined, SSR_DEADLINE_MS)

export interface ProcurementBuyerServerRead {
  /** The period the reads were asked for, whatever failed: the browser seeds and reads under it. */
  readonly choice: PeriodChoice
  readonly profile?: BuyerProfile
  /** Whose page it is, when the profile could not be read but the buyer's name could. */
  readonly name?: string
  readonly records?: BuyerRecords
  /** The API refused the identifier as an organisation's (eleven or twelve digits): the route answers 404. */
  readonly notFound?: true
}

/** The two reads side by side; a failed one is left out, and the other stands. */
export async function readProcurementBuyerForSsr(cui: string, choice: PeriodChoice): Promise<ProcurementBuyerServerRead> {
  let naming: Promise<string | null> = Promise.resolve(null)
  const [profileRead, recordsRead] = await Promise.allSettled([
    fetchProcurementBuyer(cui, choice, deadline(), (reading) => {
      naming = reading
    }),
    fetchProcurementBuyerRecords(cui, choice, BUYER_LARGEST_RECORDS, deadline()),
  ])
  if ([profileRead, recordsRead].some((read) => read.status === 'rejected' && refusesCode(read.reason, 'authorityCui'))) return { choice, notFound: true }
  const name = profileRead.status === 'rejected' ? await naming.catch(() => null) : null
  return {
    choice,
    ...(name ? { name } : {}),
    ...(profileRead.status === 'fulfilled' ? { profile: profileRead.value } : {}),
    ...(recordsRead.status === 'fulfilled' ? { records: recordsRead.value } : {}),
  }
}
