import { msg } from '@lingui/core/macro'
import type { I18n } from '@lingui/core'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { buildRouteHead, type SeoLocale } from '@/lib/page-head'
import { countyNameRo } from '@/lib/territory-counties'
import type { PlaceIdentity } from './place'

/**
 * The place page's head (client-seo-ssr, 30 November 2026): indexed, as a per-record page of the elections domain;
 * the title in the D4 shape „Name (County) — Alegeri — Transparenta.eu" (many communes share a name); a description
 * of at most 160 characters; the canonical, language alternates and `og:locale` from `buildRouteHead`, with the
 * request's origin; JSON-LD naming the page, its breadcrumb and the place by SIRUTA. A place the server could not
 * read in time is kept out of the index and named by nothing it could not prove.
 */

const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** The place's name in reader casing, with its county unless the name already carries it (the Capital, its sectors' county). */
export function placeNameWithCounty(place: PlaceIdentity, locale: SeoLocale): string {
  const name = formatEntityDisplayName(place.name, locale)
  const county = place.countyCode && countyNameRo(place.countyCode)
  if (!county || place.shape === 'capital') return name
  return fold(name).includes(fold(county)) ? name : `${name} (${county})`
}

/** The page's title, on the server and in the tab once the browser has read the place. */
export const placeDocumentTitle = (i18n: I18n, locale: SeoLocale, place: PlaceIdentity) => `${placeNameWithCounty(place, locale)} — ${i18n._(msg`Alegeri`)} — Transparenta.eu`

export function placeHead({
  i18n,
  locale,
  siteUrl,
  siruta,
  place,
}: {
  readonly i18n: I18n
  readonly locale: SeoLocale
  readonly siteUrl: string
  readonly siruta: string
  /** Absent: the server could not read the place in time (the page reads it in the browser). */
  readonly place: PlaceIdentity | undefined
}) {
  const path = `/alegeri/loc/${siruta}`
  if (!place) {
    return buildRouteHead({
      siteUrl,
      path,
      locale,
      title: i18n._(msg`Alegeri — Transparenta.eu`),
      description: i18n._(msg`Cum a votat o localitate: primăria, consiliile, Parlamentul, președintele și Parlamentul European, din rezultatele oficiale.`),
      indexable: false,
    })
  }
  const name = formatEntityDisplayName(place.name, locale)
  const withCounty = placeNameWithCounty(place, locale)
  const elections = i18n._(msg`Alegeri`)
  return buildRouteHead({
    siteUrl,
    path,
    locale,
    title: placeDocumentTitle(i18n, locale, place),
    description: i18n._(msg`Cum a votat ${name}: primăria, consiliile, Parlamentul, președintele și Parlamentul European, din rezultatele oficiale.`),
    indexable: true,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: `${withCounty} — ${elections}`,
        url: `${siteUrl}${path}`,
        inLanguage: locale,
        about: { '@type': 'AdministrativeArea', name: withCounty, identifier: { '@type': 'PropertyValue', propertyID: 'SIRUTA', value: siruta } },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: i18n._(msg`Acasă`), item: `${siteUrl}/` },
          { '@type': 'ListItem', position: 2, name: elections, item: `${siteUrl}/alegeri` },
          { '@type': 'ListItem', position: 3, name: withCounty, item: `${siteUrl}${path}` },
        ],
      },
    ],
  })
}
