import { isCanonicalCui } from '@/features/public-enterprises/lib/enterprise-cui'
import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'
import type { EnterpriseShareModel } from './templates/enterprise'
import type { ShareTemplate } from './types'

type EnterpriseLoad = ShareTemplate<{ readonly cui: string }, EnterpriseShareModel>['load']

/**
 * `/public-enterprises/$cui/share-image.png`. As the company's card: the reads and the gate run on every request and no edge keeps the
 * picture; a drawn one is kept in memory by the data it shows, never served after 24 hours.
 */
export async function handleEnterpriseShareImageRequest(request: Request, cui: string, load: EnterpriseLoad = templates.enterprise.load) {
  if (!isCanonicalCui(cui)) return staticImage(request, templates.enterprise)
  return shareImages.serve({
    request, params: { cui }, locale: imageLocale(new URL(request.url).searchParams), seconds: 0, memorySeconds: 86400, validateBeforeHit: true,
    template: { ...templates.enterprise, load },
  })
}
