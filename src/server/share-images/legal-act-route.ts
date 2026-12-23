import { legalActRouteId } from '@/features/legal/seo/legal-act-seo'
import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'
import type { LegalActShareModel } from './templates/legal-act'
import type { ShareTemplate } from './types'

type LegalActLoad = ShareTemplate<{ actId: string }, LegalActShareModel>['load']

/**
 * `/legislation/acts/$actId/share-image.png` (legislation-plan.md §4.2). The id is checked with the page's own rule
 * before anything else: anything else gets the static image, with no read, cache key or log of the value. The image
 * shows only what the page's head shows, and is never kept at the edge: its act's signal can change.
 */
export async function handleLegalActShareImageRequest(request: Request, actId: string, load: LegalActLoad = templates['legal-act'].load) {
  // The page's own spelling only (a zero-padded alias is the page's 301, never a second cache key).
  if (legalActRouteId(actId) !== actId) return staticImage(request, templates['legal-act'])
  const locale = imageLocale(new URL(request.url).searchParams)
  // The act's signal is rechecked on every request, as the company image's gate is (review round 1): no copy at the edge,
  // and a memory copy keyed by the drawn data, so a card drawn while the act was OPEN never outlives its closing.
  return shareImages.serve({ request, params: { actId }, locale, seconds: 0, memorySeconds: 86400, validateBeforeHit: true, template: { ...templates['legal-act'], load } })
}
