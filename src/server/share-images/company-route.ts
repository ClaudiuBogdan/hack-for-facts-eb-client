import { imageLocale } from './locale'
import { isShareCui } from './identifier'
import { templates } from './registry'
import type { CompanyShareModel } from './templates/company'
import type { ShareTemplate } from './types'
import { shareImages, staticImage } from './service'

type CompanyLoad = ShareTemplate<{ cui: string }, CompanyShareModel>['load']

export async function handleCompanyShareImageRequest(request: Request, cui: string, load: CompanyLoad = templates.company.load) {
  if (!isShareCui(cui)) return staticImage(request, templates.company)
  const locale = imageLocale(new URL(request.url).searchParams)
  return shareImages.serve({
    // The read and the gate run on every request; no edge cache. A drawn picture is kept in memory, keyed by the data it
    // shows, and only a request that passed the gate gets it: a closed profile, or a failed read, never does. Never served
    // after 24 hours (personal-data, 23 December 2026).
    request, params: { cui }, locale, seconds: 0, memorySeconds: 86400, validateBeforeHit: true,
    template: { ...templates.company, load },
  })
}
