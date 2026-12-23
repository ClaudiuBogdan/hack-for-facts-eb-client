import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * What the API does not say about a repeal, read by two people in the repealing law (owner, 22 December 2026;
 * confirmed by the legislation session). The status, the day and the repealing act come from the API
 * (`act-repeal.ts`).
 */

/**
 * The number of a repealing law the corpus holds only as another document: 2861289 is „Codul amenajării teritoriului,
 * urbanismului și construcțiilor", served as „Doc nr. 313329" (https://legislatie.just.ro/Public/DetaliiDocumentAfis/313329).
 * Remove once the API names the law (LEG-H0EB).
 */
const REPEALING_LAW_NAMES: Readonly<Record<string, string>> = { '2861289': 'Legea nr. 169/2026' }

export const repealingLawName = (actId: string): string | null => REPEALING_LAW_NAMES[actId] ?? null

export type ReviewedRepeal = {
  /** The clause that repeals the act. */
  readonly clause: string
  /** The earlier cases the repealed act still governs, in one sentence. */
  readonly stillGoverns: MessageDescriptor
}

const REVIEWED_REPEALS: Readonly<Record<string, ReviewedRepeal>> = {
  // Legea nr. 50/1991
  '50717': {
    clause: 'art. 576 alin. (3) lit. b)',
    stillGoverns: msg`Certificatele de urbanism emise înainte își păstrează valabilitatea, cu reguli tranzitorii (art. 582).`,
  },
  // Legea nr. 350/2001
  '158578': {
    clause: 'art. 576 alin. (3) lit. a)',
    stillGoverns: msg`Documentațiile de urbanism și de amenajare a teritoriului începute înainte rămân, ca regulă, sub regulile de la data inițierii lor (art. 582).`,
  },
}

export const reviewedRepealOf = (actId: string): ReviewedRepeal | null => REVIEWED_REPEALS[actId] ?? null
