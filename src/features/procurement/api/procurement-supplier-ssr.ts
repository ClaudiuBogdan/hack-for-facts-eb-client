import type { PeriodChoice } from '../lib/profile-period'
import { isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { RecentRecord } from '../lib/home-model'
import type { SupplierNamed, SupplierProfile } from '../lib/supplier-model'
import { refusesCode } from '../lib/refused-code'
import { soldDirectly } from '../lib/supplier-sold'
import { SUPPLIER_LARGEST_RECORDS, fetchProcurementSupplier, fetchProcurementSupplierDirect } from './procurement-supplier-api'
import { supplierHasAwards } from './procurement-supplier-award-probe'

/**
 * A firm's page's server reads, for the route loader only — as the buyer
 * page's (`procurement-buyer-ssr.ts`): both carry direct purchases, so both
 * are read on every render (D6 (root, 19 November 2026): direct-purchase reads are never kept in the server process. The API is the one enforcer, and the only windows are the CDN's ten minutes and the open-tab bound (design §24.4).), each under its own deadline rather than the request's signal (it
 * is shared across requests). A read past its deadline fails as a read; the
 * page reads it again in the browser and the render goes out `no-store`.
 */

const SSR_DEADLINE_MS = 6_000

const deadline = () => withDeadline(undefined, SSR_DEADLINE_MS)

export interface ProcurementSupplierServerRead {
  /** The period the reads were asked for, whatever failed: the browser seeds and reads under it. */
  readonly choice: PeriodChoice
  readonly profile?: SupplierProfile
  /** Whose page it is, when the profile could not be read but the firm's name could. */
  readonly named?: SupplierNamed
  readonly direct?: readonly RecentRecord[]
  /**
   * Whether a firm with no direct purchase since 2019 won any published contract award: read for the robots line only
   * (owner, D5, via root 28 November 2026), after the profile and only for such a firm, kept an hour per code and capped
   * in flight (`procurement-supplier-award-probe.ts`). Absent when not read, when the read failed or when its turn did not come.
   */
  readonly awarded?: boolean
  /** The API refused the identifier as an organisation's: the route answers 404. */
  readonly notFound?: true
}

/**
 * The two reads side by side; a failed one is left out, and the other stands. `reader`: the request's own signal, for the
 * awards question alone, which waits in a line (the reads are shared across requests and take their own deadlines).
 */
export async function readProcurementSupplierForSsr(cui: string, choice: PeriodChoice, reader?: AbortSignal): Promise<ProcurementSupplierServerRead> {
  let naming: Promise<SupplierNamed | null> = Promise.resolve(null)
  const [profileRead, directRead] = await Promise.allSettled([
    fetchProcurementSupplier(cui, choice, deadline(), (reading) => {
      naming = reading
    }),
    fetchProcurementSupplierDirect(cui, choice, SUPPLIER_LARGEST_RECORDS, deadline()),
  ])
  // The profile can fail first on another part (legacy procurement switched off): the direct read's refusal of the code itself is the same verdict.
  if ((profileRead.status === 'rejected' && isGraphQLInvalidInput(profileRead.reason)) || (directRead.status === 'rejected' && refusesCode(directRead.reason, 'supplierCui'))) return { choice, notFound: true }
  const profile = profileRead.status === 'fulfilled' ? profileRead.value : undefined
  // A withheld code (PROC-DG0B) is never asked, and no answer kept from before it was withheld outlives it: its page is noindex.
  if (profile?.withheld) supplierHasAwards.forget(cui)
  const named = profile ? null : await naming.catch(() => null)
  const awardsDecide = profile ? !profile.withheld && !soldDirectly(profile) : named?.soldDirectly === false
  const awarded = awardsDecide ? await supplierHasAwards(cui, reader).catch(() => undefined) : undefined
  return {
    choice,
    ...(profile ? { profile } : {}),
    ...(named ? { named } : {}),
    ...(directRead.status === 'fulfilled' ? { direct: directRead.value } : {}),
    ...(awarded === undefined ? {} : { awarded }),
  }
}
