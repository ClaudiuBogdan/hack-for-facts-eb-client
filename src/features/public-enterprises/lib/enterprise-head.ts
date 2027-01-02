import { msg } from '@lingui/core/macro'

import { getSiteUrl } from '@/config/env'
import { translatorFor } from '@/lib/i18n'
import { serializeForInlineScript } from '@/lib/inline-script-json'
import { breadcrumbList, localizedPageUrl } from '@/lib/page-head'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'

/**
 * `/public-enterprises/$cui`'s head, light enough for the route's eager file:
 * it reads only the few facts the loader works out on the server
 * (`enterprise-seo.ts`), never the page's model.
 */

export function publicEnterprisePath(cui: string): string {
  return `/public-enterprises/${cui}`
}

/** What the head says of the enterprise: its name, the authority a list gives, whether a list still holds it. */
export type PublicEnterpriseSeo = {
  readonly cui: string
  /** Null when no source names it: the page says its CUI, and is not indexed. */
  readonly name: string | null
  /** The authorities ANAF's list names, else the announcements'; null when neither names one. */
  readonly authority: string | null
  readonly authoritySource: 's1001' | 'json_apt' | null
  /** No list holds it any more. */
  readonly historical: boolean
  /** It has a share picture of its own; else the page shows the section's (`enterpriseShare`). */
  readonly pictured: boolean
}

/** The title while nothing is read yet: the CUI alone. */
export function neutralEnterpriseTitle(cui: string): string {
  return `CUI ${cui} — Transparenta.eu`
}

/**
 * Title, description, canonical and its language alternates, social cards,
 * and a schema.org `Organization` with its tax id. An enterprise no list
 * holds any more is not indexed. Built in the request's language, not the
 * shared Lingui instance's, which may hold another request's by the time a
 * head runs; the share picture is in English only when the address says so
 * (`shareImageLang`).
 */
export function buildPublicEnterpriseHead(seo: PublicEnterpriseSeo, locale: string, siteUrl: string = getSiteUrl(), imageLang?: 'en') {
  const english = locale === 'en'
  const translator = translatorFor(english ? 'en' : 'ro', publicEnterprisePath(seo.cui))
  const romanianUrl = `${siteUrl}${publicEnterprisePath(seo.cui)}`
  const englishUrl = `${romanianUrl}?lang=en`
  const canonical = english ? englishUrl : romanianUrl
  const { authority, cui } = seo
  const name = seo.name ?? translator._(msg`Întreprinderea cu CUI ${cui}`)
  const title = `${name} — ${translator._(msg`Întreprinderi publice`)} — Transparenta.eu`
  const description = seo.historical
    ? translator._(msg`${name} a fost întreprindere publică; nu mai apare în listele întreprinderilor publice.`)
    : authority
      ? seo.authoritySource === 's1001'
        ? translator._(msg`${name}, întreprindere publică controlată de ${authority}, după lista ANAF. Ce spun sursele publice despre ea, pe o pagină.`)
        : translator._(msg`${name}, întreprindere publică controlată de ${authority}, după anunțurile AMEPIP. Ce spun sursele publice despre ea, pe o pagină.`)
      : translator._(msg`${name}, întreprindere publică. Ce spun sursele publice despre ea, pe o pagină.`)
  // A tax id is a fact; a name no source gave is not: the CUI is never put forward as one. No `url`: it would name this page as the organization's own website.
  const organization = { '@context': 'https://schema.org', '@type': 'Organization', '@id': `${romanianUrl}#organization`, ...(seo.name ? { name: seo.name } : {}), taxID: seo.cui }
  const indexed = !seo.historical && seo.name !== null
  const trail = breadcrumbList([
    { name: translator._(msg`Întreprinderi publice`), url: localizedPageUrl({ siteUrl, path: '/public-enterprises', locale: english ? 'en' : 'ro' }) },
    { name, url: canonical },
  ])
  const image = `${romanianUrl}/share-image.png?${imageLang ? `lang=${imageLang}&` : ''}iv=${SHARE_IMAGE_VERSIONS.enterprise}`
  const alt = translator._(msg`${name}: vânzări (cifra de afaceri), an de an, și profitul sau pierderea`)
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { name: 'robots', content: indexed ? 'index,follow' : 'noindex,follow' },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Transparenta.eu' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:locale', content: english ? 'en_US' : 'ro_RO' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
      ...(seo.pictured
        ? [
            { property: 'og:image', content: image },
            { property: 'og:image:alt', content: alt },
            { property: 'og:image:width', content: '1200' },
            { property: 'og:image:height', content: '630' },
            { name: 'twitter:image', content: image },
            { name: 'twitter:image:alt', content: alt },
          ]
        : []),
    ],
    links: [
      { rel: 'canonical', href: canonical },
      { rel: 'alternate', hrefLang: 'ro', href: romanianUrl },
      { rel: 'alternate', hrefLang: 'en', href: englishUrl },
      { rel: 'alternate', hrefLang: 'x-default', href: romanianUrl },
    ],
    scripts: [organization, ...(indexed ? [trail] : [])].map((value) => ({ type: 'application/ld+json', children: serializeForInlineScript(value) })),
  }
}
