import { createFileRoute, notFound } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { isSiruta } from '@/features/elections/place/lib/cui-map'
import type { PlaceIdentity, PlaceTurnout } from '@/features/elections/place/lib/place'
import { placeHead } from '@/features/elections/place/lib/place-head'
import { electionsNoStoreHeaders } from '@/features/elections/lib/elections-head'
import { readEntityPageRequestOrigin } from '@/features/entities/page-core/bootstrap/entity-page-bootstrap'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export interface ElectionsPlaceLoaderData {
  readonly siruta: string
  /** The request's origin, the same on the server and in the browser, for the canonical (never two canonicals). */
  readonly origin?: string
  /** Present on a server render whose read succeeded; the page's own queries read it otherwise. */
  readonly identity?: PlaceIdentity
  readonly turnouts?: Readonly<Record<string, PlaceTurnout | null>>
}

/**
 * `/alegeri/loc/<SIRUTA>`, one locality's elections (owner, 30 November 2026). On the server the place is read,
 * then its turnout at every election, within one short deadline; neither names a person (the candidates' rows are
 * the browser's read). A SIRUTA that is not digits is no page; one the API has no place for is a 404; a failed read
 * is the page's own retry, its head kept out of the index (client-seo-ssr, 30 November 2026). In the browser the
 * loader starts the reads and returns at once.
 */
export const Route = createFileRoute('/alegeri/loc/$siruta')({
  ssr: true,
  loader: async ({ context, params, abortController }): Promise<ElectionsPlaceLoaderData> => {
    const { siruta } = params
    if (!isSiruta(siruta)) throw notFound()
    const origin = await readEntityPageRequestOrigin()
    const base = { siruta, ...(origin ? { origin } : {}) }
    if (!shouldBlockLoaderForSsr()) {
      // The place's identity is one small read: waited for, so the head names the place and an unknown one is a 404
      // on an in-app navigation too. A failed read leaves the page its own retry.
      const hooks = await import('@/features/elections/place/hooks/use-place')
      const identity = await context.queryClient.ensureQueryData(hooks.placeIdentityQueryOptions(siruta)).catch(() => undefined)
      if (identity === null) throw notFound()
      return { ...base, ...(identity ? { identity } : {}) }
    }
    const { readPlaceForSsr } = await import('@/features/elections/place/api/place-api')
    const read = await readPlaceForSsr(siruta, abortController.signal)
    if (read.identity === null) throw notFound()
    return { ...base, ...(read.identity ? { identity: read.identity } : {}), ...(read.turnouts ? { turnouts: read.turnouts } : {}) }
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language. A 404 has no loader data, and its head names nothing.
  head: ({ params, loaderData, match }) => {
    if (!loaderData) return {}
    const locale = match.context.locale === 'en' ? 'en' : 'ro'
    return placeHead({ i18n: translatorFor(locale), locale, siteUrl: loaderData.origin ?? getSiteUrl(), siruta: params.siruta, place: loaderData.identity })
  },
})
