import { createFileRoute } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import type { SeoLocale } from '@/lib/page-head'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { measureFromSearch, searchForMeasure } from '@/features/landing/lib/budget-map-measures'
import { readAddressQuery, searchTermFromAddress, type AddressQuery } from '@/features/landing/lib/address-search-term'
import { CHRISTMAS_ARRIVAL_SCRIPT } from '@/features/landing/lib/christmas-arrival-script'
import { isChristmas } from '@/features/landing/lib/christmas-season'
import { LANDING_SEARCH_SHORTCUT_SCRIPT } from '@/features/landing/lib/search-shortcut-script'

/**
 * The landing. Server-rendered and publicly cacheable: nothing on it is
 * personal, and the one served figure (the institution count) is fetched on
 * the client so the cached HTML never carries a snapshot of it.
 */
export const Route = createFileRoute('/')({
  ssr: true,
  // Both of the landing's keys returned, an unreadable one as undefined, so the root's passthrough search cannot keep
  // a raw value under it: the budget map's picked map (`?harta=venituri`) and the search a link opens (`?q=`), kept as
  // the router read it (`readAddressQuery`) so the address serialises back to itself.
  validateSearch: (search: Record<string, unknown>): { harta?: string; q?: AddressQuery } => ({
    harta: searchForMeasure(measureFromSearch(search.harta) ?? 'balance'),
    q: readAddressQuery(search.q),
  }),
  loader: () => ({ christmas: isChristmas(new Date()) }),
  headers: () =>
    createPublicPageCacheHeaders({
      canonicalHtml: true,
      browserMaxAgeSeconds: 3600,
      sharedMaxAgeSeconds: 3600,
      staleWhileRevalidateSeconds: 604800,
    }),
  head: ({ match, loaderData }) => ({
    ...buildHomeHead({
      searchTerm: searchTermFromAddress(match.search.q),
      locale: (match.context as { readonly locale?: string } | undefined)?.locale === 'en' ? 'en' : 'ro',
    }),
    // ⌘K is the search field's from the first paint, before the page's code has run (`search-shortcut-script.ts`).
    scripts: [{ children: LANDING_SEARCH_SHORTCUT_SCRIPT }, ...(loaderData?.christmas ? [{ children: CHRISTMAS_ARRIVAL_SCRIPT }] : [])],
  }),
})

/**
 * A search link (`/?q=`) is the landing with its field filled: the same canonical page, never a search result of its
 * own. In the address's language (`?lang=en`): its words, its canonical, its markdown twin and its language alternates.
 */
export function buildHomeHead({ searchTerm, locale = 'ro' }: { readonly searchTerm?: string; readonly locale?: SeoLocale } = {}) {
  // One slash between the site and its paths, as the shared head writes it (`localizedPageUrl`).
  const site = getSiteUrl().replace(/\/+$/u, '')
  const translator = translatorFor(locale, '/')
  const pageTitle = translator._(msg`Transparenta.eu – Date publice, pe înțeles`)
  const description = translator._(
    msg`Bugete, achiziții, legislație, justiție și instituții — fiecare cifră cu sursa și perioada ei. Caută o entitate sau pornește de la domeniul care te interesează.`,
  )
  const imageAlt = translator._(msg`Previzualizarea platformei Transparenta.eu`)
  const english = locale === 'en'
  const canonical = english ? `${site}/?lang=en` : site
  const image = `${site}/assets/images/share-image.png`

  return {
    meta: [
      { title: pageTitle },
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Transparenta.eu' },
      { property: 'og:title', content: pageTitle },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:image', content: image },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: imageAlt },
      { property: 'og:locale', content: english ? 'en_US' : 'ro_RO' },
      // The other language's page, as the shared head names it; a search link is no page of its own.
      ...(searchTerm ? [] : [{ property: 'og:locale:alternate', content: english ? 'ro_RO' : 'en_US' }]),
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: pageTitle },
      { name: 'twitter:description', content: description },
      { name: 'twitter:image', content: image },
      { name: 'twitter:image:src', content: image },
      { name: 'twitter:image:alt', content: imageAlt },
      { name: 'robots', content: searchTerm ? 'noindex,follow' : 'index,follow' },
    ],
    // The landing's markdown twin (owner, 2 Dec 2026), as every page with markdown names its own. A search link names
    // no language alternates: it is no page of its own.
    links: [
      { rel: 'canonical', href: canonical },
      ...(searchTerm
        ? []
        : [
            { rel: 'alternate', hrefLang: 'ro', href: site },
            { rel: 'alternate', hrefLang: 'en', href: `${site}/?lang=en` },
            { rel: 'alternate', hrefLang: 'x-default', href: site },
          ]),
      { rel: 'alternate', type: 'text/markdown', href: `${site}/index.md${english ? '?lang=en' : ''}` },
    ],
  }
}
