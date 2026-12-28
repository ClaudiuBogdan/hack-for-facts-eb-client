import { hasPortfolio } from '@/features/public-enterprises/lib/authority-portfolio-links'
import { usePnrrLiveProjectFacets, usePnrrLiveStatus } from '@/features/pnrr/hooks/use-pnrr-live-data'
import { useEntityAuditReports } from './use-entity-audit-reports'

/**
 * Whether the entity page offers its „Întreprinderi publice", „PNRR" and „Rapoarte de audit" views (menu and „Vezi mai
 * mult"): enterprises when the portfolio index lists the CUI (known without a read), PNRR when the release lists
 * projects for it as a beneficiary, audits when the list has a report of it. The last two are false while reading and
 * after a failure, PNRR also under an abstaining release: no entry without data (owner, 3 Dec). Their reads are the
 * same queries the cards and views use.
 */
export function useEntityConnectedPresence(cui: string): { readonly enterprises: boolean; readonly pnrr: boolean; readonly audits: boolean } {
  const audits = useEntityAuditReports(cui)
  const status = usePnrrLiveStatus()
  const facets = usePnrrLiveProjectFacets({ beneficiaryCui: cui })
  const released = status.data !== undefined && status.data.pnrrCurrentRelease?.state !== 'abstained'
  return { audits: audits.kind === 'ready', enterprises: hasPortfolio(cui), pnrr: released && (facets.data?.totalCount ?? 0) > 0 }
}
