import { createFileRoute, notFound } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { isSiruta } from '@/features/elections/place/lib/cui-map'
import type { PlaceIdentity, PlaceLead, PlaceTurnout } from '@/features/elections/place/lib/place'
import { placeHead } from '@/features/elections/place/lib/place-head'
import { electionsNoStoreHeaders } from '@/features/elections/lib/elections-head'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export interface ElectionsPlaceLoaderData extends RecordUnread {
  readonly siruta: string
  /** Present on a server render whose read succeeded; the page's own queries read it otherwise. */
  readonly identity?: PlaceIdentity
  readonly turnouts?: Readonly<Record<string, PlaceTurnout | null>>
  /** Each ballot the server read in time, with its first place or null: the page's links and first lines. */
  readonly leads?: Readonly<Record<string, PlaceLead | null>>
}

/**
 * `/alegeri/loc/<SIRUTA>`, one locality's elections (owner, 30 November 2026). The server reads a current place's
 * base turnout or checks older reporting places within the same deadline. A confirmed miss is a 404,
 * a failed or late read a 503 whose page reads it again in the browser (`markRecordUnread`).
 */
export const Route = createFileRoute('/alegeri/loc/$siruta')({
  ssr: true,
  loader: async ({ context, params, abortController }): Promise<ElectionsPlaceLoaderData> => {
    const { siruta } = params
    if (!isSiruta(siruta)) throw notFound()
    if (!shouldBlockLoaderForSsr()) {
      // Wait for identity on navigation so a historical SIRUTA has the same head as a current place.
      const hooks = await import('@/features/elections/place/hooks/use-place')
      const identity = await context.queryClient.ensureQueryData(hooks.placeIdentityQueryOptions(siruta)).catch(() => undefined)
      if (identity === null) throw notFound()
      return { siruta, ...(identity ? { identity } : {}) }
    }
    const { readPlaceForSsr } = await import('@/features/elections/place/api/place-api')
    const read = await readPlaceForSsr(siruta, abortController.signal)
    if (read.identity === null) throw notFound()
    if (!read.identity) return { siruta, ...(await markRecordUnread()) }
    return { siruta, identity: read.identity, ...(read.turnouts ? { turnouts: read.turnouts } : {}), ...(read.leads ? { leads: read.leads } : {}) }
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language. A 404 has no loader data, and its head names nothing.
  head: ({ params, loaderData, match }) => {
    if (!loaderData || loaderData.recordUnread) return {}
    const locale = match.context.locale === 'en' ? 'en' : 'ro'
    return placeHead({ i18n: translatorFor(locale, match.pathname), locale, siteUrl: match.context.siteUrl ?? getSiteUrl(), siruta: params.siruta, place: loaderData.identity })
  },
})
