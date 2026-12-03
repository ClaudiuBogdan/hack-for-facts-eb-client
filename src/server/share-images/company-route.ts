import { imageLocale } from './locale'
import { isShareCui } from './identifier'
import { templates } from './registry'
import type { CompanyShareData } from './templates/company'
import type { ShareTemplate } from './types'
import { shareImages, staticImage } from './service'

type CompanyLoad = ShareTemplate<{ cui: string }, CompanyShareData>['load']

export async function handleCompanyShareImageRequest(request: Request, cui: string, load: CompanyLoad = templates.company.load) {
  if (!isShareCui(cui)) return staticImage(request)
  const locale = imageLocale(new URL(request.url).searchParams)
  return shareImages.serve({
    request, params: { cui }, locale, seconds: 0, validateBeforeHit: true,
    template: { ...templates.company, load },
  })
}
