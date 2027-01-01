import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { ngoProfileHref } from '@/features/ngos/lib/ngo-address'
import { translatorFor } from '@/lib/i18n'
import { serializeForInlineScript } from '@/lib/inline-script-json'
import { breadcrumbList, localizedPageUrl } from '@/lib/page-head'
import type { NgoOrganization, NgoStatement } from './api'
import { keyFigures, latestStatement, needsReview, placeOf } from './model'
import { categoryLabel, isMasked, organizationName, publishedNameOf, purposeText } from './words'

/** Where a search engine cuts a description. */
const DESCRIPTION_LENGTH = 160

/**
 * An NGO profile's head — `/ngos/$cui`, or `/ngos/registry/$number` for one
 * without an admitted CUI — in the request's language (`locale`), not the shared
 * Lingui instance's: the organisation's name, and a description that says
 * what it is for where the registry's purpose is published — the reader's
 * first question — or what it is, where, and its latest revenue. A purpose
 * the registry masked (`<PERSON>`, `<LOCATION>`…) stays on the page as
 * published but is no search snippet: the made description stands in. Each
 * language has its canonical (`?lang=en`) and names the other.
 */
export function buildNgoProfileHead(
  {
    organization,
    statements,
  }: { readonly organization: NgoOrganization; readonly statements: readonly NgoStatement[] },
  locale: string,
  siteUrl: string = getSiteUrl(),
) {
  const english = locale === 'en'
  // Its one address: the CUI's where one is admitted, else the registry number's.
  const path = ngoProfileHref({ cui: organization.cui, registryNumber: organization.registryNumber }) ?? '/ngos'
  const translator = translatorFor(english ? 'en' : 'ro', path)
  const romanianUrl = `${siteUrl}${path}`
  const englishUrl = `${siteUrl}${path}?lang=en`
  const canonical = english ? englishUrl : romanianUrl

  const translate = (descriptor: MessageDescriptor) => translator._(descriptor)
  const name = organizationName(organization, translate)
  // Names repeat in the register: the code tells two organisations apart, as on a company's page. It stands beside a name only.
  const code = organization.cui ? `CIF ${organization.cui}` : organization.registryNumber
  const published = publishedNameOf(organization)
  const title = [name, published && !isMasked(published) ? code : null, 'Transparenta.eu'].filter(Boolean).join(' — ')
  const category = categoryLabel(organization.category, translate)
  const place = placeOf(organization)
  const cui = organization.cui
  const registryNumber = organization.registryNumber
  const latest = latestStatement(statements)
  const revenue = latest ? keyFigures(latest).revenue?.value : null
  const year = latest?.fiscalYear
  const amount =
    revenue != null
      ? `${new Intl.NumberFormat(english ? 'en-GB' : 'ro-RO', { maximumFractionDigits: 1 }).format(revenue >= 1e6 ? revenue / 1e6 : revenue)} ${revenue >= 1e6 ? translator._(msg`mil. lei`) : translator._(msg`lei`)}`
      : null
  const purpose = purposeText(organization)
  const flagged = needsReview(latest)
  // The same statement's flag, said right after its amount: its revenue, as published, is to verify.
  const mark = translator._(msg`de verificat`)
  const revenueSentence =
    amount && year
      ? flagged
        ? translator._(msg`Venituri de ${amount} în ${year}, de verificat, din situațiile financiare publicate.`)
        : translator._(msg`Venituri de ${amount} în ${year}, din situațiile financiare publicate.`)
      : null
  const shorten = (text: string) => (text.length > DESCRIPTION_LENGTH ? `${text.slice(0, DESCRIPTION_LENGTH - 1).replace(/\s+\S*$/u, '')}…` : text)
  const facts = (withRevenue: boolean) =>
    [
      place ? translator._(msg`${category} din ${place}.`) : `${category}.`,
      withRevenue ? revenueSentence : null,
      cui
        ? translator._(msg`CIF ${cui}, din Registrul național ONG și ANAF.`)
        : translator._(msg`Nr. registru ${registryNumber}, din Registrul național ONG.`),
    ]
      .filter(Boolean)
      .join(' ')
  let description = purpose && !isMasked(purpose) ? shorten(purpose.replace(/\s+/gu, ' ').trim()) : shorten(facts(true))
  // A flagged revenue never goes out without its mark: where the cut would keep the amount and drop the mark, no revenue.
  if (flagged && amount && description.includes(amount) && !description.includes(mark)) description = shorten(facts(false))

  const trail = breadcrumbList([
    { name: translator._(msg`ONG-uri`), url: localizedPageUrl({ siteUrl, path: '/ngos', locale: english ? 'en' : 'ro' }) },
    { name, url: canonical },
  ])

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { name: 'robots', content: 'index,follow' },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Transparenta.eu' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
      { property: 'og:locale', content: english ? 'en_US' : 'ro_RO' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ],
    links: [
      { rel: 'canonical', href: canonical },
      { rel: 'alternate', hrefLang: 'ro', href: romanianUrl },
      { rel: 'alternate', hrefLang: 'en', href: englishUrl },
      { rel: 'alternate', hrefLang: 'x-default', href: romanianUrl },
    ],
    scripts: [{ type: 'application/ld+json', children: serializeForInlineScript(trail) }],
  }
}
