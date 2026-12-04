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
 * Whether an act's own texts — its AI summary, its subject, and a citation that carries its words — may go into what
 * this page publishes beyond its body: the head, the JSON-LD and the share image (legislation-plan.md §3).
 *
 * personal-data's review (1 Dec 2026, approved by the owner) opens normative and general acts only: individual acts,
 * court decisions, acts about persons and acts whose text needed the CNP placeholder stay out. The API tells none of
 * these apart yet (legislation-prod, 4 Dec 2026), and 16 of 40 sampled individual acts name a person in their subject,
 * 2 of 40 in their AI description. So no act's text goes out until the API serves the act's indexing signal; then this
 * becomes a per-act test of that signal, failing closed.
 */
export const LEGAL_ACT_TEXT_OPEN = false

/**
 * The route's act id as the API spells it, else null (a 404 before any read). A zero-padded spelling of an id comes
 * back without its zeros (the route answers it with a 301). Ten digits at most: act ids are far below that, and no
 * address, head or image of this site carries a run of 11 or more digits (the CNP rule).
 */
export function legalActRouteId(value: string): string | null {
  const digits = /^0*([1-9][0-9]{0,9})$/u.exec(value)
  return digits ? digits[1]! : null
}

/**
 * The numbered identity of an act: up to four words, „nr.", the number, and at most the date it was given („RAPORT
 * nr. 16192 din 3 noiembrie 2026"). personal-data cleared exactly this shape on production's 225,484 citations
 * (4 Dec 2026): every prefix is an act-type word; any other tail (a parenthesis, free text) is not cleared.
 */
const NUMBERED_CITATION =
  /^\S+(?: \S+){0,3} nr\. ?\S+(?: din \d{1,2} (?:ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie) \d{4})?$/iu

/**
 * The citation the head and the share image may carry: as served when it is the act's numbered identity („Legea nr.
 * 286/2009", „Doc nr. 251408"); null for a citation that also carries words of the act (an act with no number,
 * „REGULAMENT privind …", whose words can name a person) while acts are not known to be open, and for any citation
 * with a run of 11 or more digits. The caller then names the act by its type and year.
 */
export function publicCitation({ citation }: { readonly citation: string }, textOpen: boolean): string | null {
  if (/\p{Nd}{11}/u.test(citation) || citation.trim() === '') return null
  if (textOpen) return citation
  return NUMBERED_CITATION.test(citation.trim()) && citation.length <= 60 ? citation : null
}

/**
 * A view of the act rather than the act (D1): another form's text (`?doc=`) or a jump into the text (`?nod=`). It is
 * `noindex,follow` and names no other address; the bare act URL is the indexed page.
 */
export function isLegalActPageVariant(search: { readonly doc?: string; readonly nod?: string }): boolean {
  return search.doc !== undefined || search.nod !== undefined
}

type Translate = (descriptor: MessageDescriptor) => string

/** The page's type label for the act; „Act normativ" for an act served without one. */
const typeLabelOf = (seo: Pick<LegalActSeoSnapshot, 'actType'>): string => legalActTypeLabel(seo.actType === '' ? 'unknown' : seo.actType)

/** The act's name in the head: its public citation, else its type and year („Decret din 2019"). */
function nameOf(seo: LegalActSeoSnapshot, textOpen: boolean, translate: Translate): string {
  const citation = publicCitation(seo, textOpen)
  if (citation !== null) return citation
  const type = typeLabelOf(seo)
  const year = seo.actYear
  return year === null ? type : translate(msg`${type} din ${year}`)
}

/** The issuer the page's head names: none when the act has no issuer slug. */
const issuerOf = (seo: LegalActSeoSnapshot): string | null => (seo.issuerSlug ? legalIssuerLabel(seo.issuerSlug) : null)

/** A text's first word, lower case, without diacritics: „Hotărârea" → „hotararea". */
const foldWord = (text: string): string => (text.trim().split(/\s/u)[0] ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** A status the page states as a status: an unknown one (null, „necunoscut") says nothing. */
const knownStatus = (status: LegalActStatus | null): LegalActStatus | null => (status === null || status === 'necunoscut' ? null : status)

/**
 * At most 160 characters, from what the head prints: the act's name with its type and issuer, the status, the entry
 * into force, the gazette issue. Too long: the issue goes first, then the entry into force, then the issuer; a part is
 * never cut. With `textOpen` (an act known to be open, §3), the AI description the page shows under „Pe scurt",
 * clamped at a word.
 */
export function describeLegalAct({ seo, locale, textOpen }: { readonly seo: LegalActSeoSnapshot; readonly locale: SeoLocale; readonly textOpen: boolean }): string {
  if (textOpen && seo.aiDescription !== null) return clampDescription(seo.aiDescription)
  const translator = translatorFor(locale)
  const translate: Translate = (descriptor) => translator._(descriptor)

  const name = nameOf(seo, textOpen, translate)
  const label = typeLabelOf(seo)
  // „Legea nr. 2/2020 — Lege" says it twice; „OUG nr. 41/2026 — Ordonanță de urgență" spells out what the citation
  // abbreviates. The type is named only when the name's first word does not already start like it.
  const type = seo.actType !== '' && !foldWord(name).startsWith(foldWord(label).slice(0, 4)) ? label : null
  const issuer = issuerOf(seo)
  const status = knownStatus(seo.status)
  const statusWord = status === null ? null : legalStatusLabel(status).toLocaleLowerCase(locale === 'en' ? 'en-GB' : 'ro-RO')
  const inForce = seo.entryIntoForce ? formatLegalDate(seo.entryIntoForce, locale) : null
  const issueDay = seo.publication?.issueDate ? formatLegalDate(seo.publication.issueDate, locale) : null
  const issueNumber = seo.publication ? String(seo.publication.issueNumber) : null

  const identity = (withIssuer: boolean) => {
    const kind = [type, withIssuer ? issuer : null].filter((part): part is string => part !== null).join(', ')
    return kind === '' ? `${name}.` : `${name} — ${kind}.`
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
 * The act page's head (contract C2–C5; legislation-plan.md §4.1): the act's name as the title, a factual description,
 * one canonical with its language alternates, the page's own social tags and share image, and JSON-LD: a `WebPage`
 * about a schema.org `Legislation`, from what the head prints. No act text unless `textOpen`.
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
  const translate: Translate = (descriptor) => translator._(descriptor)
  const path = `/legislation/acts/${seo.actId}`
  const name = nameOf(seo, textOpen, translate)
  const title = `${name} — ${SITE_NAME}`
  const description = describeLegalAct({ seo, locale, textOpen })
  const indexable = !isLegalActPageVariant(search)
  const canonical = localizedPageUrl({ siteUrl, path, locale })
  const actNodeId = `${localizedPageUrl({ siteUrl, path, locale: 'ro' })}#act`

  // Only one issuer the page names: never „Mai mulți emitenți" or „Act internațional" as an organisation.
  const issuer = seo.issuerNamed ? issuerOf(seo) : null
  const legalForce = legalForceOf(seo.status)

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
                  { '@type': 'ListItem', position: 1, name: translate(msg`Acasă`), item: localizedPageUrl({ siteUrl, path: '/', locale }) },
                  { '@type': 'ListItem', position: 2, name: translate(msg`Legislație`), item: localizedPageUrl({ siteUrl, path: '/legislation', locale }) },
                  { '@type': 'ListItem', position: 3, name, item: canonical },
                ],
              },
            },
            {
              '@type': 'Legislation',
              '@id': actNodeId,
              name,
              // The law's own language: its text is Romanian whatever the page's language.
              inLanguage: 'ro',
              legislationJurisdiction: { '@type': 'Country', name: 'România' },
              legislationType: typeLabelOf(seo),
              ...(issuer ? { legislationPassedBy: { '@type': 'Organization', name: issuer } } : {}),
              ...(seo.publication?.issueDate ? { datePublished: seo.publication.issueDate } : {}),
              ...(legalForce ? { legislationLegalForce: legalForce } : {}),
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
