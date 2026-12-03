import { hasPortfolio } from '@/features/public-enterprises/lib/authority-portfolio-links'
import { usePnrrLiveProjectFacets, usePnrrLiveStatus } from '@/features/pnrr/hooks/use-pnrr-live-data'

/**
 * Whether the entity page offers its „Întreprinderi publice" and „PNRR" views (menu and „Vezi mai mult"): enterprises
 * when the portfolio index lists the CUI (known without a read), PNRR when the release lists projects for it as a
 * beneficiary. The PNRR answer is false while reading, after a failure and under an abstaining release: no entry
 * without data (owner, 3 Dec). The facets read is the same query the PNRR card and view use.
 */
export function useEntityConnectedPresence(cui: string): { readonly enterprises: boolean; readonly pnrr: boolean } {
  const status = usePnrrLiveStatus()
  const facets = usePnrrLiveProjectFacets({ beneficiaryCui: cui })
  const released = status.data !== undefined && status.data.pnrrCurrentRelease?.state !== 'abstained'
  return { enterprises: hasPortfolio(cui), pnrr: released && (facets.data?.totalCount ?? 0) > 0 }
}
