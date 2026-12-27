import { imageLocale } from '../share-images/locale'
import { templates } from '../share-images/registry'
import { imageHeaders, shareImages, staticImage } from '../share-images/service'
import { isShareCui } from '../share-images/identifier'
import { parseEntityShareFilterContext } from '../share-images/adapters/entity'

export * from '../share-images/adapters/entity'

/** One card for an institution, whichever of its two addresses (`/entities`, `/primarie`) asks. */
export async function handleEntityShareImageRequest({ request, cui }: {
  readonly request: Request
  readonly cui?: string
}) {
  if (!isShareCui(cui)) return staticImage(request, templates.entity)
  const url = new URL(request.url)
  const context = parseEntityShareFilterContext(url.searchParams)
  if (context.mainCreditorCui && !isShareCui(context.mainCreditorCui)) return staticImage(request, templates.entity)
  const locale = imageLocale(url.searchParams)
  return shareImages.serve({
    request, template: templates.entity, params: { cui, context: { ...context, lang: locale } },
    locale, seconds: 86400,
  })
}

export function buildShareImageResponseHeaders({ cacheable }: { readonly cacheable: boolean }) {
  return imageHeaders(cacheable ? 86400 : 0)
}
