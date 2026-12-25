import type { MessageDescriptor } from '@lingui/core'
import type { LegalActDetail, LegalActStatus } from '@/schemas/legal'
import { cleanSummaryText, headPublication, originalPortalUrl } from '../lib/act-facts'
import { HUB_CODES } from '../lib/legal-hub-codes'
import { isJointIssuers } from '../lib/legal-vocabulary'
import type { LegalActAccess } from './legal-act-access'

/**
 * What the act page's head says, read by the route's loader from the act it rendered. The loader imports this module
 * on demand: the route file, which every page's route tree carries, must not bring the legal data schemas
 * (`-route-tree-weight.test.ts`), and the head builder reads only this snapshot.
 */
export type LegalActSeoSnapshot = {
  readonly actId: string
  /** The page's h1 as served: „Legea nr. 286/2009"; for an act with no number, words of the act („REGULAMENT privind …"). */
  readonly citation: string
  readonly actType: string
  readonly actYear: number | null
  readonly issuerSlug: string | null
  /** The issuer is one organisation the page names: not several run together, not „Act internațional". */
  readonly issuerNamed: boolean
  readonly status: LegalActStatus | null
  /** The law that rejected this ordinance („Legea nr. 117/2001"): the head says it in place of the status word. */
  readonly rejectedBy: string | null
  readonly entryIntoForce: string | null
  /** The publication the page's head states (`headPublication`): a sure gazette match, else the Portal's masthead line. */
  readonly publication: { readonly issueNumber: number; readonly issueDate: string | null } | null
  /** The Portal's page of the act as published, when the head links it (`originalPortalUrl`). */
  readonly portalUrl: string | null
  /**
   * The AI summary's formal description, as the page shows it under „Pe scurt". The head uses it only for an act
   * known to be open (`LEGAL_ACT_TEXT_OPEN`, legislation-plan.md §3).
   */
  readonly aiDescription: string | null
  /** The server's signal (`legalActAccess`): false for a person-marked act or one with no readable signal (noindex). */
  readonly indexable: boolean
  /**
   * The everyday name of an act the hub lists („Codul fiscal", `legal-hub-codes.ts`): what people search for, and ours,
   * not words of the act, so it also names a code whose category is closed. Null for every other act, for a closed page,
   * and for a listed id the layer serves under another citation.
   */
  readonly knownAs: MessageDescriptor | null
  /** The masthead subject the server serves for an OPEN act, its guards applied; null otherwise. */
  readonly subject: string | null
}

export function buildLegalActSeoSnapshot(act: LegalActDetail, access: LegalActAccess): LegalActSeoSnapshot {
  const publication = headPublication(act)
  const issuer = act.issuerSlug
  const knownAs = access.indexable ? (HUB_CODES.find((code) => code.actId === act.actId && code.servedAs === act.displayCitation)?.name ?? null) : null
  return {
    actId: act.actId,
    citation: act.displayCitation,
    actType: act.actType.trim(),
    actYear: act.actYear,
    issuerSlug: issuer,
    issuerNamed: issuer !== null && issuer !== 'act-international' && !isJointIssuers(issuer),
    status: act.status,
    rejectedBy: act.rejectedBy?.name ?? null,
    entryIntoForce: act.entryIntoForce,
    publication: publication === null ? null : { issueNumber: publication.issueNumber, issueDate: publication.issueDate },
    portalUrl: originalPortalUrl(act, publication?.issueDate ?? null),
    aiDescription: cleanSummaryText(act.summary?.description ?? null),
    indexable: access.indexable,
    knownAs,
    subject: access.open ? access.subject : null,
  }
}
