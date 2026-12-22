import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * Whole repeals the served status does not know yet, each read by two people in the repealing law (owner, 22 December
 * 2026; confirmed by the legislation session). Such an act is shown as repealed and names the law that did it.
 *
 * Temporary: remove this file and its uses (revert the commit that added it) once the API's own status says „Abrogat" for both (LEG-N168).
 */
export type ReviewedRepeal = {
  /** The repealed act (`legalAct.actId`). */
  readonly actId: string
  readonly repealedBy: { readonly actId: string; readonly citation: string }
  /** The gazette day of the repealing law. The day it takes effect is not printed: no source states it. */
  readonly publishedOn: string
  /** The clause that repeals the act. */
  readonly clause: string
  /** The earlier cases the repealed act still governs, in one sentence. */
  readonly stillGoverns: MessageDescriptor
}

/** Codul amenajării teritoriului, urbanismului și construcțiilor, Monitorul Oficial nr. 661/2026; in force 15 days after
 * publication (art. 575). Read at https://legislatie.just.ro/Public/DetaliiDocumentAfis/313329. */
const CODE = {
  // Its page here is titled „Doc nr. 313329": the site holds the law only as the code's own document.
  repealedBy: { actId: '2861289', citation: 'Legea nr. 169/2026' },
  publishedOn: '2026-08-10',
} as const

const REVIEWED_REPEALS: readonly ReviewedRepeal[] = [
  {
    // Legea nr. 50/1991
    actId: '50717',
    ...CODE,
    clause: 'art. 576 alin. (3) lit. b)',
    stillGoverns: msg`Certificatele de urbanism emise înainte își păstrează valabilitatea, cu reguli tranzitorii (art. 582).`,
  },
  {
    // Legea nr. 350/2001
    actId: '158578',
    ...CODE,
    clause: 'art. 576 alin. (3) lit. a)',
    stillGoverns: msg`Documentațiile de urbanism și de amenajare a teritoriului începute înainte rămân, ca regulă, sub regulile de la data inițierii lor (art. 582).`,
  },
]

export function reviewedRepealOf(actId: string): ReviewedRepeal | null {
  return REVIEWED_REPEALS.find((repeal) => repeal.actId === actId) ?? null
}
