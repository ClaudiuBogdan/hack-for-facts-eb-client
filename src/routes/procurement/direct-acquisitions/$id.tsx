import { DA_DISCLOSURE_CACHE, DA_ROUTE_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, readRequestOrigin, type RecordUnread } from '@/lib/ssr/page-response'
import type { ProcurementDirectPurchaseInitialData } from '@/features/procurement/components/direct-purchase/procurement-direct-purchase-page'
import type { DirectPurchase } from '@/features/procurement/lib/direct-purchase-model'
import { procurementDirectPurchaseKeys } from '@/features/procurement/lib/direct-purchase-keys'
import { buildDirectPurchaseDocumentTitle } from '@/features/procurement/lib/procurement-page-titles'
import { PURCHASE_RECORDS_IN_SEARCH } from '@/features/procurement/lib/purchase-records-search'

type DirectPurchaseLoaderData = ProcurementDirectPurchaseInitialData & RecordUnread & { readonly siteUrl?: string }

/**
 * A server render with every part read, under a known publication (D6). A
 * purchase with no context to read (`null`) is whole without one, and so is one
 * whose supplier's own page was not read.
 */
function isWholeRender(data: DirectPurchaseLoaderData | undefined): data is DirectPurchaseLoaderData & { readonly purchase: DirectPurchase } {
  return Boolean(data?.purchase && !data.purchase.partial && data.context !== undefined && !data.context?.partial && data.disclosure)
}

/**
 * Whether the page names its Romanian and English addresses as each other's
 * translation: a whole render that holds nothing back — no withheld, masked
 * or unlisted supplier, no text waiting for its privacy review.
 */
function namesBothLanguages(data: DirectPurchaseLoaderData | undefined): boolean {
  if (!isWholeRender(data)) return false
  const { supplier, withheldText, detail } = data.purchase
  return !supplier.withheld && !supplier.unlinked && !withheldText.title && !withheldText.description && !withheldText.lines && !detail?.redacted
}

/**
 * One direct purchase. The purchase, its context and the supplier's own page are read on the server
 * (kept there ten minutes, under a deadline — see
 * `procurement-direct-purchase-ssr.ts`) and seed the page's queries; on a
 * client-side navigation the loader starts the purchase's read and returns at
 * once, so the page frame paints and fills in. A record SEAP does not have is
 * a 404 on the server, and the page's own verdict in the browser.
 *
 * Once the API serves direct acquisitions release 1, a legacy link leads to
 * the release's id for the same purchase (found by its portal code): on the
 * server a 302 (the release can be switched off again); in the browser the
 * purchase's read follows it and the page replaces the URL, so a navigation
 * is never held. Off, or with no such purchase in the release, the legacy
 * page stands.
 */
export const Route = createFileRoute('/procurement/direct-acquisitions/$id')({
  ssr: true,
  // D6: a page left keeps no loader data in the router (root, 19 November 2026): its seed may name a supplier a publish withholds.
  ...DA_ROUTE_CACHE,
  loader: async ({ context, params }): Promise<DirectPurchaseLoaderData> => {
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/procurement/hooks/use-procurement-direct-purchase')
      void context.queryClient.prefetchQuery(hooks.procurementDirectPurchaseQueryOptions(params.id)).catch(() => undefined)
      return { id: params.id }
    }
    const siteUrl = await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)
    // Read directly, not through the query client: a query created on the
    // server is dehydrated with the server's clock, so a copy served from a
    // shared cache would look stale on mount and read again.
    const { readProcurementDirectPurchaseForSsr, resolveLegacyLinkForSsr } = await import('@/features/procurement/api/procurement-direct-purchase-ssr')
    const link = await resolveLegacyLinkForSsr(params.id)
    if (link.kind === 'release') {
      // The language alone goes along: nothing else on the address belongs to the release's page.
      const search = context.locale === 'en' ? { lang: 'en' as const } : undefined
      throw redirect({ to: '/procurement/direct-acquisitions/$id', params: { id: link.id }, search, replace: true, statusCode: 302 })
    }
    // Unresolved: nothing is served that the next read could contradict — the browser reads it, and the render is not kept.
    if (link.kind === 'failed') return { id: params.id, siteUrl, ...(await markRecordUnread()) }
    const { seededUnder } = await import('@/features/procurement/api/procurement-da-release-status')
    const read = await seededUnder(() => readProcurementDirectPurchaseForSsr(params.id))
    if (read.purchase === null) throw notFound()
    // A release id while the release is off: not available yet — no 404, and a 503, as a failed or late read is: nothing
    // names the purchase (`markRecordUnread`).
    return { ...read, siteUrl, ...(read.purchase ? {} : await markRecordUnread()) }
  },
  // A render with a failed or partial read is served once and read again, never cached for everyone.
  headers: ({ loaderData }) => ({
    ...(PURCHASE_RECORDS_IN_SEARCH ? {} : { 'X-Robots-Tag': 'noindex, follow' }),
    // D6: a render whose publication is unknown is kept nowhere.
    ...(!isWholeRender(loaderData)
      ? // The layout's cache headers merge key by key: a CDN directive of its own would outlive this one.
        { ...createNoStoreHeaders(), 'CDN-Cache-Control': 'no-store' }
      : createPublicPageCacheHeaders({
          // D6: within one publish (`disclosure-cache.ts`).
          ...DA_DISCLOSURE_CACHE,
          vary: ['Accept-Encoding', 'Cookie'],
        })),
  }),
  // In the request's own language: the shared Lingui instance may hold another request's by the time a head that waited on its loader runs.
  head: ({ params, loaderData, match }) => {
    if (loaderData?.recordUnread) return PURCHASE_RECORDS_IN_SEARCH ? {} : { meta: [{ name: 'robots', content: 'noindex,follow' }] }
    const translator = translatorFor(match.context.locale, match.pathname)
    const path = `/procurement/direct-acquisitions/${params.id}`
    const urlIn = (locale: SeoLocale) => localizedPageUrl({ siteUrl: loaderData?.siteUrl ?? getSiteUrl(), path, locale })
    // Each language names itself and the other only where both are the same whole public page; any other render names the bare address, as before.
    const translated = namesBothLanguages(loaderData)
    const canonical = urlIn(translated ? match.context.locale : 'ro')
    // After a client-side navigation the loader returns no purchase: the query cache may hold it.
    const purchase = loaderData?.purchase ?? match.context.queryClient.getQueryData<DirectPurchase | null>(procurementDirectPurchaseKeys.purchase(params.id)) ?? null
    const title = buildDirectPurchaseDocumentTitle(translator, { id: params.id, title: purchase?.title, authorityName: purchase?.authority.name })
    const what = purchase?.title
    const buyer = purchase?.authority.name
    if (!PURCHASE_RECORDS_IN_SEARCH) {
      const kind = [translator._(msg`Achiziție directă`), buyer, translator._(msg`Achiziții publice`), 'Transparenta.eu'].filter(Boolean).join(' — ')
      const about = translator._(msg`O achiziție directă din SEAP: ce s-a cumpărat, de la cine, cu cât și cum s-a făcut.`)
      return {
        meta: [
          { title },
          { name: 'robots', content: 'noindex,follow' },
          { name: 'description', content: about },
          { property: 'og:title', content: kind },
          { property: 'og:description', content: about },
          { name: 'twitter:title', content: kind },
          { name: 'twitter:description', content: about },
        ],
        links: [],
      }
    }
    // D6: the head never names the supplier — it outlives the body (a refresh, a new publication), and is shared beyond the page.
    const description =
      what && buyer
        ? translator._(msg`${what}: achiziția directă a instituției ${buyer}, din SEAP — ce s-a cumpărat, de la cine, cu cât și cum s-a făcut.`)
        : translator._(msg`O achiziție directă din SEAP: ce s-a cumpărat, de la cine, cu cât și cum s-a făcut.`)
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
      links: [
        { rel: 'canonical', href: canonical },
        ...(translated
          ? [
              { rel: 'alternate', hrefLang: 'ro', href: urlIn('ro') },
              { rel: 'alternate', hrefLang: 'en', href: urlIn('en') },
              { rel: 'alternate', hrefLang: 'x-default', href: urlIn('ro') },
            ]
          : []),
      ],
    }
  },
})
