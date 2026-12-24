import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, DESCRIPTION_MAX_LENGTH, formatCompactAmount, localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import { siteOrganizationId } from '@/lib/site-organization'
import type { PrivateCompanySearchState } from '@/schemas/private-company-profile-search'
import { legalFormName } from '../lib/company-legal-forms'
import { ANAF_SITE_URL, MF_OPEN_DATA_URL, ONRC_OPEN_DATA_URL } from '../lib/company-source-urls'
import { isCompanyProfileStateVariant } from './company-profile-variants'
import type { CompanySeoSnapshot } from './company-seo-snapshot'

const SITE_NAME = 'Transparenta.eu'

type Translator = { readonly _: (descriptor: MessageDescriptor) => string }

/**
 * The page's title, for the head (server path) and the browser tab (`useClientDocumentTitle`), one format so the two
 * cannot drift: "OMV Petrom SA — CUI 1590082 — Transparenta.eu" (owner's D4, the heading's casing; the CUI is what
 * people search a company by). A closed company (PRIV-GC4D: a person's business) is not named in it.
 */
export function buildPrivateCompanyDocumentTitle({ cui, name, open }: Pick<CompanySeoSnapshot, 'cui' | 'name' | 'open'>, translator: Translator): string {
  return `${open ? name : translator._(msg`Profil firmă`)} — CUI ${cui} — ${SITE_NAME}`
}

/**
 * The tab's title while no company is shown — loading, hidden under the
 * registry pin, failed, not found: the CUI alone, as the route `head` writes
 * it before a profile lands. Written explicitly, because a title left alone
 * keeps the name of a company the page no longer shows.
 */
export function buildPrivateCompanyNeutralTitle(cui: string): string {
  return `CUI ${cui}`
}

function lowerFirst(text: string, locale: SeoLocale): string {
  return text.charAt(0).toLocaleLowerCase(locale === 'en' ? 'en-GB' : 'ro-RO') + text.slice(1)
}

/**
 * At most 160 characters, from what the page prints: the company, its form and place, and its last filed year's
 * turnover and employees (a whole year, reported amounts). Too long: the place goes first, then the figures; a figure
 * is never cut. No public-money figure until its label names what it sums (CSEO-011).
 */
function describeCompany(seo: CompanySeoSnapshot, translator: Translator, locale: SeoLocale): string {
  const { name, place, latest } = seo
  const form = lowerFirst(legalFormName(seo.legalForm, (descriptor) => translator._(descriptor)) ?? translator._(msg`Firmă`), locale)
  const subject = (withPlace: boolean) => (withPlace && place ? translator._(msg`${name}, ${form} din ${place}.`) : translator._(msg`${name}, ${form}.`))

  const year = latest?.year ?? 0
  const turnover = latest?.turnover != null ? formatCompactAmount(latest.turnover, 'RON', locale) : null
  const employees = latest?.employees != null ? new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO').format(latest.employees) : null
  const figures = !latest
    ? null
    : turnover && employees
      ? translator._(msg`Cifra de afaceri de ${turnover} și ${employees} salariați în ${year}.`)
      : turnover
        ? translator._(msg`Cifra de afaceri de ${turnover} în ${year}.`)
        : employees
          ? translator._(msg`${employees} salariați în ${year}.`)
          : null

  const candidates = [
    figures ? `${subject(true)} ${figures}` : null,
    figures ? `${subject(false)} ${figures}` : null,
    subject(true),
    subject(false),
    translator._(msg`Profilul firmei ${name} în registrul ONRC și datele fiscale publice ANAF.`),
  ].filter((text): text is string => text !== null)
  return candidates.find((text) => text.length <= DESCRIPTION_MAX_LENGTH) ?? candidates[candidates.length - 1]
}

/**
 * The company profile's head (contract C2–C5; companies-profile-plan §2, §4).
 *
 * - **Open** (`seo.open`): title, description, one canonical, language alternates, social tags and the markdown
 *   alternate; JSON-LD `WebPage` + `Organization` from what the page prints (no street, no founding date: ONRC
 *   records a date, not a founding). A view (`?plati=`, D1) is `noindex,follow` and names no other address.
 * - **Closed** (PRIV-GC4D): it publishes less than the page shows: a title without the name, a generic description,
 *   `noindex,follow`, and no social tags, JSON-LD or markdown, so no link preview or index carries the person's name.
 */
export function buildPrivateCompanyRouteHead({
  seo,
  locale,
  siteUrl,
  search,
  imageLang,
}: {
  readonly seo: CompanySeoSnapshot
  readonly locale: SeoLocale
  readonly siteUrl: string
  readonly search: PrivateCompanySearchState
  /** The share image's language: English only when the page's URL says so (`shareImageLang`). */
  readonly imageLang?: 'en'
}) {
  const path = `/companies/${seo.cui}`
  const translator = translatorFor(locale, path)
  const title = buildPrivateCompanyDocumentTitle(seo, translator)

  if (!seo.open) {
    const description = translator._(msg`Profilul firmei în registrul ONRC și datele fiscale publice ANAF.`)
    return buildRouteHead({ siteUrl, path, locale, title, description, indexable: false, social: false })
  }

  const description = describeCompany(seo, translator, locale)
  const indexable = !isCompanyProfileStateVariant(search)
  const canonical = localizedPageUrl({ siteUrl, path, locale })
  const companyId = `${localizedPageUrl({ siteUrl, path, locale: 'ro' })}#company`
  const jsonLd = indexable
    ? [
        {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebPage',
              '@id': canonical,
              url: canonical,
              name: title,
              description,
              inLanguage: locale,
              isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: siteUrl },
              about: { '@id': companyId },
              // The sources, by their official addresses: ONRC's catalogue for the registration, the Ministry of
              // Finance's for the annual statements and ANAF by its home page (never its web service or that service's
              // documentation, owner, 5 Dec 2026). Addresses, not inline objects: Search Console read an inline source
              // as a Dataset item and flagged it (5 Dec 2026). No dateModified: the API serves no reliable date for the data.
              isBasedOn: [ONRC_OPEN_DATA_URL, MF_OPEN_DATA_URL, ANAF_SITE_URL],
              // Transparenta.eu is the root route's Organization node, named by its @id only.
              publisher: { '@id': siteOrganizationId() },
              breadcrumb: {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: translator._(msg`Acasă`), item: localizedPageUrl({ siteUrl, path: '/', locale }) },
                  { '@type': 'ListItem', position: 2, name: translator._(msg`Firme`), item: localizedPageUrl({ siteUrl, path: '/companies', locale }) },
                  { '@type': 'ListItem', position: 3, name: seo.name, item: canonical },
                ],
              },
            },
            {
              '@type': 'Organization',
              '@id': companyId,
              name: seo.name,
              legalName: seo.legalName,
              taxID: seo.cui,
              identifier: { '@type': 'PropertyValue', propertyID: 'CUI', value: seo.cui },
              ...(seo.county ? { address: { '@type': 'PostalAddress', addressRegion: seo.county, addressCountry: 'RO' } } : {}),
            },
          ],
        },
      ]
    : []

  return buildRouteHead({
    siteUrl, path, locale, title, description, indexable, jsonLd, markdownAlternate: true,
    // English only when the page's URL says so, never by the request's language (owner, 3 Dec 2026).
    // A company without a picture of its own has the section's, which describes itself.
    image: seo.pictured
      ? { url: `${siteUrl}${path}/share-image.png?${imageLang ? `lang=${imageLang}&` : ''}iv=${SHARE_IMAGE_VERSIONS.company}`, alt: translator._(msg`${seo.name}: vânzări (cifra de afaceri), an de an`), width: 1200, height: 630 }
      : undefined,
  })
}
