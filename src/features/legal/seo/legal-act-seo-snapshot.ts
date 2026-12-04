import type { LegalActDetail, LegalActStatus } from '@/schemas/legal'
import { cleanSummaryText, headPublication, originalPortalUrl } from '../lib/act-facts'
import { isConsolidationVersion } from '../lib/legal-versions'

/**
 * What the act page's head says, read by the route's loader from the act it rendered. The loader imports this module
 * on demand: the route file, which every page's route tree carries, must not bring the legal data schemas
 * (`-route-tree-weight.test.ts`), and the head builder reads only this snapshot.
 */
export type LegalActSeoSnapshot = {
  readonly actId: string
  /** The page's h1: „Legea nr. 286/2009". */
  readonly citation: string
  readonly actType: string
  readonly issuerSlug: string | null
  readonly status: LegalActStatus | null
  readonly entryIntoForce: string | null
  /** The publication the page's head states (`headPublication`): a sure gazette match, else the Portal's masthead line. */
  readonly publication: { readonly issueNumber: number; readonly issueDate: string | null } | null
  /** The Portal's page of the act as published, when the head links it (`originalPortalUrl`). */
  readonly portalUrl: string | null
  /** The day of the consolidated text shown by default, when the default text is a consolidation. */
  readonly consolidatedOn: string | null
  /**
   * The AI summary's formal description, as the page shows it under „Pe scurt". The head uses it only for an act
   * known to be open (`LEGAL_ACT_TEXT_OPEN`, legislation-plan.md §3).
   */
  readonly aiDescription: string | null
}

export function buildLegalActSeoSnapshot(act: LegalActDetail): LegalActSeoSnapshot {
  const publication = headPublication(act)
  return {
    actId: act.actId,
    citation: act.displayCitation,
    actType: act.actType.trim(),
    issuerSlug: act.issuerSlug,
    status: act.status,
    entryIntoForce: act.entryIntoForce,
    publication: publication === null ? null : { issueNumber: publication.issueNumber, issueDate: publication.issueDate },
    portalUrl: originalPortalUrl(act, publication?.issueDate ?? null),
    consolidatedOn: act.canonical !== null && isConsolidationVersion(act.canonical) ? act.canonical.versionDate : null,
    aiDescription: cleanSummaryText(act.summary?.description ?? null),
  }
}
