import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, clampDescription, DESCRIPTION_MAX_LENGTH, localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import type { LegalActStatus } from '@/schemas/legal'
import { formatLegalDate } from '../lib/legal-format'
import { legalActTypeLabel, legalIssuerLabel, legalStatusLabel } from '../lib/legal-vocabulary'
import type { LegalActSeoSnapshot } from './legal-act-seo-snapshot'

const SITE_NAME = 'Transparenta.eu'

/**
 * Whether an act's own texts — its AI summary and, once served, its subject — may go into what this page publishes
 * beyond its body: the head's description, the JSON-LD and the share image (legislation-plan.md §3).
 *
 * personal-data's review (1 Dec 2026, approved by the owner) opens normative and general acts only: individual acts,
 * court decisions, acts about persons and acts whose text needed the CNP placeholder stay out. The API tells none of
 * these apart yet (legislation-prod, 4 Dec 2026), and 16 of 40 sampled individual acts name a person in their subject,
 * 2 of 40 in their AI description. So no act's text goes out until the API serves the act's indexing signal; then this
 * becomes a per-act test of that signal, failing closed.
 */
export const LEGAL_ACT_TEXT_OPEN = false

/** The largest act id the API takes (a Postgres bigint). */
const MAX_ACT_ID = 9223372036854775807n

/** The route's act id as the API spells it (a positive integer, no leading zero), else null: a 404 before any read. */
export function legalActRouteId(value: string): string | null {
  if (!/^[1-9][0-9]{0,18}$/u.test(value)) return null
  return BigInt(value) <= MAX_ACT_ID ? value : null
}

/**
 * A view of the act rather than the act (D1): another form's text (`?doc=`) or a jump into the text (`?nod=`). It is
 * `noindex,follow` and names no other address; the bare act URL is the indexed page.
 */
export function isLegalActPageVariant(search: { readonly doc?: string; readonly nod?: string }): boolean {
  return search.doc !== undefined || search.nod !== undefined
}

/** The tab's and the head's title: the citation, as the page's h1 says it. */
export function legalActDocumentTitle(seo: Pick<LegalActSeoSnapshot, 'citation'>): string {
  return `${seo.citation} — ${SITE_NAME}`
}

type Translate = (descriptor: MessageDescriptor) => string

/** The issuer the page's head names: none when the act has no issuer slug. */
const issuerOf = (seo: LegalActSeoSnapshot): string | null => (seo.issuerSlug ? legalIssuerLabel(seo.issuerSlug) : null)

/** A text's first word, lower case, without diacritics: „Hotărârea" → „hotararea". */
const foldWord = (text: string): string => (text.trim().split(/\s/u)[0] ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** A status the page states as a status: an unknown one (null, „necunoscut") says nothing. */
const knownStatus = (status: LegalActStatus | null): LegalActStatus | null => (status === null || status === 'necunoscut' ? null : status)

/**
 * At most 160 characters, from what the head prints: the citation with its type and issuer, the status, the entry
 * into force, the gazette issue. Too long: the issue goes first, then the entry into force, then the issuer; a part is
 * never cut. With `textOpen` (an act known to be open, §3), the AI description the page shows under „Pe scurt",
 * clamped at a word.
 */
export function describeLegalAct({ seo, locale, textOpen }: { readonly seo: LegalActSeoSnapshot; readonly locale: SeoLocale; readonly textOpen: boolean }): string {
  if (textOpen && seo.aiDescription !== null) return clampDescription(seo.aiDescription)
  const translator = translatorFor(locale)
  const translate: Translate = (descriptor) => translator._(descriptor)

  const citation = seo.citation
  const label = seo.actType === '' ? null : legalActTypeLabel(seo.actType)
  // „Legea nr. 2/2020 — Lege" says it twice; „OUG nr. 41/2026 — Ordonanță de urgență" spells out what the citation
  // abbreviates. The type is named only when the citation's first word does not already start like it.
  const type = label !== null && !foldWord(citation).startsWith(foldWord(label).slice(0, 4)) ? label : null
  const issuer = issuerOf(seo)
  const status = knownStatus(seo.status)
  const statusWord = status === null ? null : legalStatusLabel(status).toLocaleLowerCase(locale === 'en' ? 'en-GB' : 'ro-RO')
  const inForce = seo.entryIntoForce ? formatLegalDate(seo.entryIntoForce, locale) : null
  const issueDay = seo.publication?.issueDate ? formatLegalDate(seo.publication.issueDate, locale) : null
  const issueNumber = seo.publication ? String(seo.publication.issueNumber) : null

  const identity = (withIssuer: boolean) => {
    const kind = [type, withIssuer ? issuer : null].filter((part): part is string => part !== null).join(', ')
    return kind === '' ? `${citation}.` : `${citation} — ${kind}.`
  }
  const statusPart = statusWord === null ? null : translate(msg`Stare: ${statusWord}.`)
  const inForcePart = inForce === null ? null : translate(msg`Intrare în vigoare: ${inForce}.`)
  const issuePart =
    issueNumber === null ? null : issueDay === null ? translate(msg`Publicat în Monitorul Oficial nr. ${issueNumber}.`) : translate(msg`Publicat în Monitorul Oficial nr. ${issueNumber} din ${issueDay}.`)
  const join = (...parts: ReadonlyArray<string | null>) => parts.filter((part): part is string => part !== null).join(' ')

  const candidates = [
    join(identity(true), statusPart, inForcePart, issuePart),
    join(identity(true), statusPart, inForcePart),
    join(identity(true), statusPart),
    join(identity(false), statusPart),
    identity(false),
  ]
  return candidates.find((text) => text.length <= DESCRIPTION_MAX_LENGTH) ?? clampDescription(candidates[candidates.length - 1]!)
}

/** schema.org's legal force, from the page's status; nothing for an unknown or suspended act. */
function legalForceOf(status: LegalActStatus | null): string | null {
  switch (status) {
    case 'in-vigoare':
    case 'modificat':
      return 'https://schema.org/InForce'
    case 'abrogat-partial':
      return 'https://schema.org/PartiallyInForce'
    case 'abrogat':
    case 'iesit-din-vigoare':
      return 'https://schema.org/NotInForce'
    default:
      return null
  }
}

/**
 * The act page's head (contract C2–C5; legislation-plan.md §4.1): the citation as the title, a factual description,
 * one canonical with its language alternates, the page's own social tags and share image, and JSON-LD: a `WebPage`
 * about a schema.org `Legislation`, from what the head prints. No AI text and no subject unless `textOpen`.
 * A view (`?doc=`, `?nod=`, D1) is `noindex,follow` and names no other address.
 */
export function buildLegalActRouteHead({
  seo,
  locale,
  siteUrl,
  search,
  imageLang,
  textOpen = LEGAL_ACT_TEXT_OPEN,
}: {
  readonly seo: LegalActSeoSnapshot
  readonly locale: SeoLocale
  readonly siteUrl: string
  readonly search: { readonly doc?: string; readonly nod?: string }
  /** The share image's language: English only when the page's URL says so (`shareImageLang`). */
  readonly imageLang?: 'en'
  readonly textOpen?: boolean
}) {
  const translator = translatorFor(locale)
  const path = `/legislation/acts/${seo.actId}`
  const title = legalActDocumentTitle(seo)
  const description = describeLegalAct({ seo, locale, textOpen })
  const indexable = !isLegalActPageVariant(search)
  const canonical = localizedPageUrl({ siteUrl, path, locale })
  const actNodeId = `${localizedPageUrl({ siteUrl, path, locale: 'ro' })}#act`

  const issuer = issuerOf(seo)
  const legalForce = legalForceOf(seo.status)
  const type = seo.actType === '' ? null : legalActTypeLabel(seo.actType)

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
              about: { '@id': actNodeId },
              breadcrumb: {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: translator._(msg`Acasă`), item: localizedPageUrl({ siteUrl, path: '/', locale }) },
                  { '@type': 'ListItem', position: 2, name: translator._(msg`Legislație`), item: localizedPageUrl({ siteUrl, path: '/legislation', locale }) },
                  { '@type': 'ListItem', position: 3, name: seo.citation, item: canonical },
                ],
              },
            },
            {
              '@type': 'Legislation',
              '@id': actNodeId,
              name: seo.citation,
              // The law's own language: its text is Romanian whatever the page's language.
              inLanguage: 'ro',
              legislationJurisdiction: { '@type': 'Country', name: 'România' },
              ...(type ? { legislationType: type } : {}),
              ...(issuer ? { legislationPassedBy: { '@type': 'GovernmentOrganization', name: issuer } } : {}),
              ...(seo.publication?.issueDate ? { datePublished: seo.publication.issueDate } : {}),
              ...(legalForce ? { legislationLegalForce: legalForce } : {}),
              ...(seo.consolidatedOn ? { legislationDateVersion: seo.consolidatedOn } : {}),
              ...(seo.portalUrl ? { sameAs: seo.portalUrl } : {}),
            },
          ],
        },
      ]
    : []

  return buildRouteHead({
    siteUrl,
    path,
    locale,
    title,
    description,
    indexable,
    jsonLd,
    // English only when the page's URL says so, never by the request's language (owner, 3 Dec 2026).
    image: { url: `${siteUrl}${path}/share-image.png?${imageLang ? `lang=${imageLang}&` : ''}iv=${SHARE_IMAGE_VERSIONS['legal-act']}`, alt: title, width: 1200, height: 630 },
  })
}
