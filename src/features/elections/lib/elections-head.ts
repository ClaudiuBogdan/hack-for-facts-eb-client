import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { buildRouteHead, type RouteHeadInput } from '@/lib/page-head'

/** The elections pages' document head and cache headers, one shape for the four routes. */
export function electionsPageHead({
  siteUrl,
  indexed = true,
  ...page
}: Pick<RouteHeadInput, 'path' | 'locale' | 'title' | 'description' | 'breadcrumb'> & {
  /** The site's address, from the root's context. */
  readonly siteUrl: string | undefined
  /** False for a reader's own question (an analysis page with a key set): kept out of the index, with no canonical. */
  readonly indexed?: boolean
}) {
  return buildRouteHead({ ...page, siteUrl: siteUrl ?? getSiteUrl(), indexable: indexed })
}

/**
 * Every elections render is served once and never kept: the catalog is a
 * first metadata release, read fresh on each request. The layout's cache
 * headers merge key by key, so the CDN directive is set here too, or the
 * layout's own would outlive this one.
 */
export function electionsNoStoreHeaders(): Record<string, string> {
  return { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
}
