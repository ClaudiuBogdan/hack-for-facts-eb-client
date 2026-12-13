import { DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { explorerSearchOf, parseProcurementHomeSearch, PROCUREMENT_HOME_KEYS } from '@/schemas/procurement-home'
import type { ProcurementHomeInitialData } from '@/features/procurement/components/home/procurement-home-page'

/**
 * `/procurement` is the front door; the explorer (overview, list, rankings)
 * moved to `/procurement/search`, and `/procurement/analytics` answers its
 * questions now. An old deep link that still carries an explorer choice is
 * redirected there, its question in the analytics page's words, with the
 * rest of what it carried (the language, the currency), less the front
 * door's own choices — the idiom `/companies` uses for the retired
 * company directory's links.
 *
 * The national picture, the categories and the year's largest contract
 * awards are read on the server, each under its own deadline
 * (`procurement-home-ssr.ts`), and seed the page's queries; the newest
 * month's records wait for the national read's month, in the browser. On a
 * client-side navigation the loader starts them and returns at once, so the
 * page frame paints and the bands fill in.
 */
export const Route = createFileRoute('/procurement/')({
  ssr: true,
  // D6: a page left keeps no loader data in the router (root, 19 November 2026): its seed may name a supplier a publish withholds.
  ...DA_ROUTE_CACHE,
  validateSearch: parseProcurementHomeSearch,
  beforeLoad: async ({ location, abortController }) => {
    const raw = location.search as Record<string, unknown>
    // Straight to the analytics page, not through the explorer's old address. The
    // translation is imported only then: it builds the old explorer's schema,
    // which the route tree must not carry (docs/route-contracts.md).
    if (explorerSearchOf(raw)) {
      const { analyticsRedirectSearch } = await import('@/features/procurement/lib/analytics-legacy')
      // The reader went elsewhere while it downloaded: this navigation is over, and must not redirect.
      if (abortController.signal.aborted) return
      throw redirect({ to: '/procurement/analytics', search: analyticsRedirectSearch(raw, PROCUREMENT_HOME_KEYS), replace: true })
    }
  },
  loader: async ({ context }): Promise<ProcurementHomeInitialData> => {
    const { homeYear } = await import('@/features/procurement/lib/home-model')
    const hooks = await import('@/features/procurement/hooks/use-procurement-home')
    const year = homeYear()
    if (!shouldBlockLoaderForSsr()) {
      void context.queryClient.prefetchQuery(hooks.procurementHomeNationalQueryOptions(year)).catch(() => undefined)
      void context.queryClient.prefetchQuery(hooks.procurementHomeCategoriesQueryOptions(year)).catch(() => undefined)
      void context.queryClient.prefetchQuery(hooks.procurementHomeAwardsQueryOptions(year)).catch(() => undefined)
      return { year }
    }
    // Read directly, not through the query client: a query created on the
    // server is dehydrated with the server's clock, so a copy served from a
    // shared cache would look stale on mount and read again. The loader's
    // data seeds the page's queries with the browser's clock.
    const { readProcurementHomeForSsr } = await import('@/features/procurement/api/procurement-home-ssr')
    const { seededUnder } = await import('@/features/procurement/api/procurement-da-release-status')
    return seededUnder(() => readProcurementHomeForSsr(year))
  },
  // Never kept by a shared cache, whatever the loader read (CACHE-002, root 25 November 2026): the page renders from the
  // reader's cookies, and the owner left edge caching for later (28 November). The layout's cache headers merge key by key,
  // so the CDN directive is set here too: one of the layout's own would outlive this one.
  headers: () => ({ ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }),
  // In the request's own language: the shared Lingui instance may hold another
  // request's by the time a head that waited on its loader runs.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    const canonical = `${getSiteUrl()}/procurement`
    const title = `${translator._(msg`Achiziții publice`)} — Transparenta.eu`
    const description = translator._(
      msg`Ce cumpără statul și de la cine: contractele și achizițiile directe ale instituțiilor publice, pe categorii, firme, județe și ani, din SEAP.`,
    )
    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:url', content: canonical },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
      links: [{ rel: 'canonical', href: canonical }],
    }
  },
})
