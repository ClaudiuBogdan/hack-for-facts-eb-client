import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { buildLegalActRouteHead, legalActRouteId } from '@/features/legal/seo/legal-act-seo'
import type { LegalActSeoSnapshot } from '@/features/legal/seo/legal-act-seo-snapshot'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { shareImageLang } from '@/lib/share-image-version'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { createDegradedHeaders, markResponseDegraded } from '@/lib/ssr/page-response'
import { legalReaderSearchSchema, type LegalReaderSearch } from '@/schemas/legal-search'
import type { LegalActDetail } from '@/schemas/legal'

/**
 * How long a browser load (a navigation, a preload, the re-run after a late render) waits for the act's access signal
 * before the head closes to indexing. A server render waits as long as for the act (`resolveLegalActSsrLimits`).
 */
const BROWSER_ACCESS_READ_DEADLINE_MS = 2000

export type LegalActRouteLoaderData = {
  /** Absent on a server render past the SSR deadline (`ssrStatus`): the browser reads the act itself. */
  readonly act?: LegalActDetail | null
  /** What the head says, read from the act by the loader (the head builder never sees the act itself). */
  readonly seo?: LegalActSeoSnapshot
  /** The act is open (`legalActAccess`), or one of the main codes (`knownAs`): the page offers its quoting tool. */
  readonly quotable?: boolean
  /** The day in Bucharest at this read: the page's render on the server and its first one in the browser share it. */
  readonly today?: string
  /** `timed-out`: the server served the page's frame past the SSR deadline, as a 503 no cache keeps. */
  readonly ssrStatus?: 'timed-out'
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
 *
 * A server render waits for the act within the SSR deadline
 * (docs/superpowers/specs/2026-12-08-legislation-act-ssr-deadline-design.md;
 * `LEGAL_ACT_SSR_DEADLINE_MS`, else 4 s; `src/features/legal/lib/legal-act-ssr-deadline.ts`).
 * A read still running at the limit is not aborted: the page's frame goes out
 * as a 503 with `Retry-After`, stored by no cache, with no act and no head of
 * its own, so crawlers retry instead of indexing it; the browser reads the act
 * and re-runs this loader once to restore the head (the lazy route). In the
 * browser the loader waits for the act as before, with no deadline.
 *
 * The act's access signal (legislation-plan.md §12) is read beside the act: on
 * a server render under the same limit (the default when the limit is off), in
 * the browser under 2 s. A signal that is missing, failed, malformed or late
 * closes the page to indexing (noindex,follow, no canonical).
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
  loader: async ({ params, abortController, context }) => {
    // Imported here, not at the top: the API module brings the live adapter, the
    // data schemas and the mock fixtures, which the route tree must not carry.
    // The head's snapshot module too: it reads the act with the legal schemas' helpers.
    // A deadline on a server render only. In the browser (a navigation, a preload, the re-run after a late render) the
    // loader waits for the act as it always has, never loads the deadline modules, and so never answers late there.
    const serverRender = shouldBlockLoaderForSsr()
    // The newest word on quoting the act, for the page (the lazy route): what an earlier answer allowed does not count from
    // here to the new one. In the browser only: a server render hands its answer over with the page.
    const noteQuoting = (allowed: boolean) => {
      if (!serverRender) context.queryClient.setQueryData(['legal', 'act-quoting', params.actId], allowed)
    }
    noteQuoting(false)
    // The act page's limits, read once per server render (an invalid `LEGAL_ACT_SSR_DEADLINE_MS` warns once): the act
    // read's deadline and the access signal's cutoff come from the same value.
    const serverLimits = serverRender
      ? Promise.all([import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'), import('@/features/legal/lib/legal-act-ssr-deadline')]).then(
          ([{ settleWithinDeadline }, { resolveLegalActSsrLimits, warnLegalActPastDeadline }]) => ({
            settleWithinDeadline,
            warnLegalActPastDeadline,
            ...resolveLegalActSsrLimits(),
          }),
        )
      : undefined
    // The act's access signal is its own read (legislation-plan.md §12), started with the act's read and never
    // rejecting (review round 1): a failed, late or missing signal closes the page to indexing, never fails or holds it,
    // and a definite 404 does not wait for it. Its cutoff on a server render is the act page's limit, one knob for both
    // reads (client-seo-ssr, 9 Dec 2026: the largest acts' signal takes 1.4–2.0 s), so the render's worst case stays
    // the act limit; in the browser it stays 2 s.
    const accessRead = Promise.all([import('@/features/legal/seo/legal-act-access'), serverLimits])
      .then(([{ withinMs }, limits]) =>
        withinMs(
          import('@/features/legal/api/legal-act-access-api').then(({ fetchLegalActAccess }) => fetchLegalActAccess(params.actId, abortController.signal)),
          limits ? limits.accessCutoffMs : BROWSER_ACCESS_READ_DEADLINE_MS,
        ),
      )
      .catch(() => null)
    const [{ fetchLegalActDetail }, { buildLegalActSeoSnapshot }, { legalActAccess }, { bucharestToday }, server] = await Promise.all([
      import('@/features/legal/api/legal-act-api'),
      import('@/features/legal/seo/legal-act-seo-snapshot'),
      import('@/features/legal/seo/legal-act-access'),
      import('@/features/legal/lib/legal-coverage'),
      serverLimits,
    ])
    let act: LegalActDetail | null
    if (server === undefined) {
      act = await fetchLegalActDetail(params.actId, abortController.signal)
    } else {
      const outcome = await server.settleWithinDeadline(fetchLegalActDetail(params.actId, abortController.signal), server.deadline)
      if (outcome.status === 'timed-out') {
        // Neither the act nor its access signal is waited for: the shell carries nothing of the act.
        server.warnLegalActPastDeadline(params.actId)
        await markResponseDegraded()
        return { ssrStatus: 'timed-out' } satisfies LegalActRouteLoaderData
      }
      act = outcome.value
    }
    if (act === null) throw notFound()
    const access = legalActAccess(await accessRead)
    const seo = buildLegalActSeoSnapshot(act, access)
    const quotable = access.open || seo.knownAs !== null
    noteQuoting(quotable)
    return { act, seo, quotable, today: bucharestToday() } satisfies LegalActRouteLoaderData
  },
  // A shell served past the SSR deadline is temporary: no-store for the browser and the CDN, and Retry-After.
  headers: ({ loaderData }) =>
    (loaderData as LegalActRouteLoaderData | undefined)?.ssrStatus === 'timed-out'
      ? { ...createDegradedHeaders(), 'CDN-Cache-Control': 'no-store' }
      : createPublicPageCacheHeaders({
          sharedMaxAgeSeconds: 600,
          staleWhileRevalidateSeconds: 3600,
        }),
  head: ({ loaderData, match }) => {
    const data = loaderData as LegalActRouteLoaderData | undefined
    // No act, no head of its own: the not-found page and a shell past the deadline keep the root's, as the server
    // renders them (no robots, no canonical, no JSON-LD).
    if (!data?.seo) return {}
    return buildLegalActRouteHead({
      seo: data.seo,
      locale: match.context.locale,
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      search: match.search as LegalReaderSearch,
      imageLang: shareImageLang(match.search),
    })
  },
})
