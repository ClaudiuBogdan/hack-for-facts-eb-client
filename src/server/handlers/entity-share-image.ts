import { imageLocale } from '../share-images/locale'
import { templates } from '../share-images/registry'
import { imageHeaders, shareImages, staticImage } from '../share-images/service'
import type { EntityPageRouteId } from '@/features/entities/page-core/types'
import { isShareCui } from '../share-images/identifier'
import { parseEntityShareFilterContext } from '../share-images/adapters/entity'

export * from '../share-images/adapters/entity'

export async function handleEntityShareImageRequest({ request, cui, routeId = 'entities' }: {
  readonly request: Request
  readonly cui?: string
  readonly routeId?: EntityPageRouteId
}) {
  if (!isShareCui(cui)) return staticImage(request, templates.entity)
  const url = new URL(request.url)
  const context = parseEntityShareFilterContext(url.searchParams)
  if (context.mainCreditorCui && !isShareCui(context.mainCreditorCui)) return staticImage(request, templates.entity)
  const locale = imageLocale(url.searchParams)
  return shareImages.serve({
    request, template: templates.entity, params: { cui, context: { ...context, lang: locale }, siteUrl: url.origin, routeId },
    locale, seconds: 86400,
  })
}

export function buildShareImageResponseHeaders({ cacheable }: { readonly cacheable: boolean }) {
  return imageHeaders(cacheable ? 86400 : 0)
}
