import { imageLocale } from '../share-images/locale'
import { templates } from '../share-images/registry'
import { imageHeaders, shareImages, staticImage } from '../share-images/service'
import { PNRR_RELEASE_ID_PATTERN } from '@/features/pnrr/lib/pnrr-overview-request'
import { loadPnrrCard, type PnrrShareImageFacts } from '../share-images/adapters/pnrr'

export * from '../share-images/adapters/pnrr'

export async function handlePnrrShareImageRequest(request: Request, options: {
  readonly readFacts?: () => Promise<PnrrShareImageFacts | null>
} = {}) {
  const query = new URL(request.url).searchParams
  const release = query.get('release')
  // The page's own release check, before admission or any read (Astra-high review #2).
  if (release !== null && !PNRR_RELEASE_ID_PATTERN.test(release)) return staticImage(request, templates.pnrr)
  return shareImages.serve({
    request, params: { release }, locale: imageLocale(query), seconds: 3600, validateBeforeHit: true,
    template: options.readFacts ? { ...templates.pnrr, load: input => loadPnrrCard(input, options.readFacts) } : templates.pnrr,
  })
}

export function buildPnrrShareImageResponseHeaders({ cacheable }: { readonly cacheable: boolean }) {
  return imageHeaders(cacheable ? 3600 : 0)
}
