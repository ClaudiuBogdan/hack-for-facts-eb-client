import { legalActRouteId } from '@/features/legal/seo/legal-act-seo'
import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'
import type { LegalActShareModel } from './templates/legal-act'
import type { ShareTemplate } from './types'

type LegalActLoad = ShareTemplate<{ actId: string }, LegalActShareModel>['load']

/**
 * `/legislation/acts/$actId/share-image.png` (legislation-plan.md §4.2). The id is checked with the page's own rule
 * before anything else: anything else gets the static image, with no read, cache key or log of the value. An image is
 * kept a day at the edge and in memory, like the entity's: it shows only what the page's head shows.
 */
export async function handleLegalActShareImageRequest(request: Request, actId: string, load: LegalActLoad = templates['legal-act'].load) {
  // The page's own spelling only (a zero-padded alias is the page's 301, never a second cache key).
  if (legalActRouteId(actId) !== actId) return staticImage(request)
  const locale = imageLocale(new URL(request.url).searchParams)
  return shareImages.serve({ request, params: { actId }, locale, seconds: 86400, template: { ...templates['legal-act'], load } })
}
