import { imageLocale } from './locale'
import { isShareCui } from './identifier'
import { templates } from './registry'
import type { ProfileShareModel } from './templates/profile'
import type { ShareTemplate } from './types'
import { shareImages, staticImage } from './service'

type CompanyLoad = ShareTemplate<{ cui: string }, ProfileShareModel>['load']

export async function handleCompanyShareImageRequest(request: Request, cui: string, load: CompanyLoad = templates.company.load) {
  if (!isShareCui(cui)) return staticImage(request)
  const locale = imageLocale(new URL(request.url).searchParams)
  return shareImages.serve({
    // No copy anywhere: no edge cache and no memory copy, so a closed profile never outlives its gate.
    request, params: { cui }, locale, seconds: 0, memorySeconds: 0, validateBeforeHit: true,
    template: { ...templates.company, load },
  })
}
