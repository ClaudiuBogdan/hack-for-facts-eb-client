import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildLegalActRouteHead, legalActRouteId } from '@/features/legal/seo/legal-act-seo'
import type { LegalActSeoSnapshot } from '@/features/legal/seo/legal-act-seo-snapshot'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shareImageLang } from '@/lib/share-image-version'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { legalReaderSearchSchema, type LegalReaderSearch } from '@/schemas/legal-search'
import type { LegalActDetail } from '@/schemas/legal'

/** How long the page waits for the act's access signal before it renders closed to indexing. */
const ACCESS_READ_DEADLINE_MS = 2000

export type LegalActRouteLoaderData = {
  readonly act: LegalActDetail | null
  /** What the head says, read from the act by the loader (the head builder never sees the act itself). */
  readonly seo?: LegalActSeoSnapshot
  /** The request's origin, so the head's canonical is the same on the server and in the browser. */
  readonly siteUrl?: string
}

/**
 * The whole act lives here — fișa AND text on one page (user decision
 * 2026-08-10). `?doc=` reads a non-canonical expression; `?nod=` is a
 * document_nodes PATH deep link into the text. The old `/text` sibling
 * redirects here with its search intact.
 *
 * Status (contract C1, legislation-plan.md §4.1): an id that is no act id is a
 * 404 before any read, a zero-padded one a 301 to its spelling, and the API's
 * `legalAct: null` a 404. A failed read throws and stays an error: an API
 * outage is never served as 404s.
 */
export const Route = createFileRoute('/legislation/acts/$actId')({
  validateSearch: legalReaderSearchSchema,
  beforeLoad: ({ params, location }) => {
    const actId = legalActRouteId(params.actId)
    if (actId === null) throw notFound()
    if (actId !== params.actId) {
      throw redirect({ to: '/legislation/acts/$actId', params: { actId }, search: location.search, hash: location.hash, replace: true, statusCode: 301 })
    }
  },
  loader: async ({ params, abortController }) => {
    // Imported here, not at the top: the API module brings the live adapter, the
    // data schemas and the mock fixtures, which the route tree must not carry.
    // The head's snapshot module too: it reads the act with the legal schemas' helpers.
    // The act's access signal is its own read (legislation-plan.md §12), under its own deadline and never rejecting
    // (review round 1): a failed, stalled or missing read closes the page to indexing, never fails or holds it, and a
    // definite 404 does not wait for it.
    const accessRead = import('@/features/legal/seo/legal-act-access').then(({ withinMs }) =>
      withinMs(
        import('@/features/legal/api/legal-act-access-api').then(({ fetchLegalActAccess }) => fetchLegalActAccess(params.actId, abortController.signal)),
        ACCESS_READ_DEADLINE_MS,
      ),
    ).catch(() => null)
    const [{ fetchLegalActDetail }, { buildLegalActSeoSnapshot }, { legalActAccess }] = await Promise.all([
      import('@/features/legal/api/legal-act-api'),
      import('@/features/legal/seo/legal-act-seo-snapshot'),
      import('@/features/legal/seo/legal-act-access'),
    ])
    const act = await fetchLegalActDetail(params.actId, abortController.signal)
    if (act === null) throw notFound()
    const [access, siteUrl] = await Promise.all([
      accessRead,
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    return { act, seo: buildLegalActSeoSnapshot(act, legalActAccess(access)), ...(siteUrl ? { siteUrl } : {}) } satisfies LegalActRouteLoaderData
  },
  headers: () =>
    createPublicPageCacheHeaders({
      sharedMaxAgeSeconds: 600,
      staleWhileRevalidateSeconds: 3600,
    }),
  head: ({ loaderData, match }) => {
    const data = loaderData as LegalActRouteLoaderData | undefined
    // No act, no head of its own: the not-found page keeps the root's, as the server renders it.
    if (!data?.seo) return {}
    return buildLegalActRouteHead({
      seo: data.seo,
      locale: match.context.locale,
      siteUrl: data.siteUrl ?? getSiteUrl(),
      search: match.search as LegalReaderSearch,
      imageLang: shareImageLang(match.search),
    })
  },
})
