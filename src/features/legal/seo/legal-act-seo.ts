import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, clampDescription, DESCRIPTION_MAX_LENGTH, localizedPageUrl, type SeoLocale } from '@/lib/page-head'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import type { LegalActStatus } from '@/schemas/legal'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '../lib/act-data-limit'
import { formatLegalDate } from '../lib/legal-format'
import { legalActTypeLabel, legalIssuerLabel, legalStatusLabel } from '../lib/legal-vocabulary'
import type { LegalActSeoSnapshot } from './legal-act-seo-snapshot'

const SITE_NAME = 'Transparenta.eu'

/**
 * Whether an act's own texts — its AI summary, its body, and a citation that carries its words — may go into what this
 * page publishes beyond its body: the head, the JSON-LD and the share image (legislation-plan.md §3, §12).
 *
 * The subject is no longer behind this switch: the server serves it for OPEN acts only, with its guards
 * (`legalActAccess`). The AI summary and the text stay off: personal-data's condition 1 keeps them until the server
 * can tell which acts needed the CNP placeholder (item (c), not approved), or an equivalent is reviewed.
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
 * A view of the act rather than the act (D1): another form's text (`?doc=`), a jump into the text (`?nod=`) or the
 * changes since a day (`?de=`). It is `noindex,follow` and names no other address; the bare act URL is the indexed page.
 */
export function isLegalActPageVariant(search: { readonly doc?: string; readonly nod?: string; readonly de?: string }): boolean {
  return search.doc !== undefined || search.nod !== undefined || search.de !== undefined
}

type Translate = (descriptor: MessageDescriptor) => string

/** The page's type label for the act; „Act normativ" for an act served without one. */
const typeLabelOf = (seo: Pick<LegalActSeoSnapshot, 'actType'>): string => legalActTypeLabel(seo.actType === '' ? 'unknown' : seo.actType)

/**
 * The act's name in the head: the everyday name of a code the hub lists, its citation beside it („Codul fiscal (Legea nr.
 * 227/2015)"); the Constitution's alone, for the layer cites it as „Doc nr. 47355". Any other act: `citedName`.
 */
function nameOf(seo: LegalActSeoSnapshot, textOpen: boolean, translate: Translate): string {
  const cited = citedName(seo, textOpen, translate)
  if (seo.knownAs === null) return cited
  const known = translate(seo.knownAs)
  return cited.startsWith('Doc ') ? known : `${known} (${cited})`
}

/** The served subject, where the name does not already say it: none beside a code's everyday name. */
const subjectBesideName = (seo: LegalActSeoSnapshot): string | null => (seo.knownAs === null ? seo.subject : null)

/** The act's public citation, else its type and year („Decret din 2019"). */
function citedName(seo: LegalActSeoSnapshot, textOpen: boolean, translate: Translate): string {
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

/** Nine served subjects in ten have up to 334 characters and stay whole in the JSON-LD name; the longest has 2,410. */
const LEGISLATION_NAME_MAX_LENGTH = 400

/** Cut at a word, and never after an abbreviation whose number the cut took („… a Guvernului nr…", „… (art…"). */
const cutSubject = (text: string, maxLength?: number): string => clampDescription(text, maxLength).replace(/(?:[ (]+(?:nr|art|alin|lit|pct|poz|str)\.?)+…$/iu, '…')

/** An act that does not apply, or only in part: what a searcher must read before its subject. */
const NOT_IN_FORCE: ReadonlySet<LegalActStatus | null> = new Set(['abrogat', 'abrogat-partial', 'iesit-din-vigoare', 'suspendat'])

/** A sentence's one full stop: none after a cut, none beside the stop of an abbreviation („… S.A."). */
const stopped = (text: string): string => (/[.…]$/u.test(text) ? text : `${text}.`)

/**
 * At most 160 characters, from what the head prints: the act's name with its type and issuer, the status, the entry
 * into force, the gazette issue. Too long: the issue goes first, then the entry into force, then the issuer; a part is
 * never cut. An OPEN act's subject comes first: when no fact fits beside it, the act's name and the subject's first words
 * stand alone, cut at a word (half the subjects run past 168 characters; what a law is about tells a searcher more than
 * its dates). An act that applies no longer keeps its status beside the cut subject: that word is never dropped for want
 * of room. The English page keeps its facts instead: the subject is served in Romanian only. With `textOpen` (an act known to be open, §3), the AI description the page shows under „Pe scurt",
 * clamped at a word.
 */
export function describeLegalAct({ seo, locale, textOpen }: { readonly seo: LegalActSeoSnapshot; readonly locale: SeoLocale; readonly textOpen: boolean }): string {
  if (textOpen && seo.aiDescription !== null) return clampDescription(seo.aiDescription)
  const translator = translatorFor(locale, `/legislation/acts/${seo.actId}`)
  const translate: Translate = (descriptor) => translator._(descriptor)

  const name = nameOf(seo, textOpen, translate)
  const subject = subjectBesideName(seo)
  const label = typeLabelOf(seo)
  // „Legea nr. 2/2020 — Lege" says it twice; „OUG nr. 41/2026 — Ordonanță de urgență" spells out what the citation
  // abbreviates. The type is named only when the name's first word does not already start like it.
  const type = seo.actType !== '' && seo.knownAs === null && !foldWord(name).startsWith(foldWord(label).slice(0, 4)) ? label : null
  const issuer = issuerOf(seo)
  const status = knownStatus(seo.status)
  const statusWord = status === null ? null : legalStatusLabel(status).toLocaleLowerCase(locale === 'en' ? 'en-GB' : 'ro-RO')
  const inForce = seo.entryIntoForce ? formatLegalDate(seo.entryIntoForce, locale) : null
  const issueDay = seo.publication?.issueDate ? formatLegalDate(seo.publication.issueDate, locale) : null
  const issueNumber = seo.publication ? String(seo.publication.issueNumber) : null

  const identity = (withIssuer: boolean, withSubject = false) => {
    const kind = [type, withIssuer ? issuer : null].filter((part): part is string => part !== null).join(', ')
    const named = withSubject && subject !== null ? `${name} ${subject}` : name
    return stopped(kind === '' ? named : `${named} — ${kind}`)
  }
  // The status and the date after which it may be out of date are one part: never one without the other.
  const changesLimit = LEGAL_CHANGES_KNOWN_UNTIL === null ? null : formatLegalDate(LEGAL_CHANGES_KNOWN_UNTIL, locale)
  // A rejected ordinance is out of force for good: no later change can overtake that.
  const { rejectedBy } = seo
  const statusPart =
    statusWord === null
      ? null
      : rejectedBy !== null
        ? translate(msg`Stare: respinsă prin ${rejectedBy}.`)
        : changesLimit === null
          ? translate(msg`Stare: ${statusWord}.`)
          : translate(msg`Stare: ${statusWord} (schimbările de după ${changesLimit} pot lipsi).`)
  const inForcePart = inForce === null ? null : translate(msg`Intrare în vigoare: ${inForce}.`)
  const issuePart =
    issueNumber === null ? null : issueDay === null ? translate(msg`Publicat în Monitorul Oficial nr. ${issueNumber}.`) : translate(msg`Publicat în Monitorul Oficial nr. ${issueNumber} din ${issueDay}.`)
  const join = (...parts: ReadonlyArray<string | null>) => parts.filter((part): part is string => part !== null).join(' ')

  const endedPart = NOT_IN_FORCE.has(status) ? statusPart : null
  const cutToRoom = () => {
    const text = cutSubject(`${name} ${subject}`, DESCRIPTION_MAX_LENGTH - 1 - (endedPart === null ? 0 : endedPart.length + 1))
    return join(stopped(text), endedPart)
  }

  const candidates = [
    // An OPEN act's served subject says what the act is about: first, and cut at a word when no sentence with it fits.
    ...(subject !== null
      ? [join(identity(true, true), statusPart, inForcePart, issuePart), join(identity(true, true), statusPart), join(identity(false, true), endedPart), ...(locale === 'ro' ? [cutToRoom()] : [])]
      : []),
    join(identity(true), statusPart, inForcePart, issuePart),
    join(identity(true), statusPart, inForcePart),
    join(identity(true), statusPart),
    join(identity(false), statusPart),
    identity(false),
  ]
  return candidates.find((text) => text.length <= DESCRIPTION_MAX_LENGTH) ?? clampDescription(candidates[candidates.length - 1]!)
}

/**
 * schema.org's legal force, from the page's status; nothing for an unknown or suspended act. The value stands alone,
 * with no room for a limit: while later repeals may be missing, an act's force is not claimed, only its end.
 */
function legalForceOf(status: LegalActStatus | null): string | null {
  const repealsMayBeMissing = LEGAL_CHANGES_KNOWN_UNTIL !== null
  switch (status) {
    case 'in-vigoare':
    case 'modificat':
      return repealsMayBeMissing ? null : 'https://schema.org/InForce'
    case 'abrogat-partial':
      return repealsMayBeMissing ? null : 'https://schema.org/PartiallyInForce'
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
  readonly search: { readonly doc?: string; readonly nod?: string; readonly de?: string }
  /** The share image's language: English only when the page's URL says so (`shareImageLang`). */
  readonly imageLang?: 'en'
  readonly textOpen?: boolean
}) {
  const path = `/legislation/acts/${seo.actId}`
  const translator = translatorFor(locale, path)
  const translate: Translate = (descriptor) => translator._(descriptor)
  const name = nameOf(seo, textOpen, translate)
  // An OPEN act's served subject completes its name („Legea nr. 286/2009 privind Codul penal"); in the title, cut at a
  // word so the title stays readable.
  const subject = subjectBesideName(seo)
  // The subject gets what is left of about 110 characters after the name and the site's name (review round 1).
  const subjectRoom = Math.max(24, 110 - name.length - SITE_NAME.length - 4)
  const title = `${subject !== null ? `${name} ${cutSubject(subject, subjectRoom)}` : name} — ${SITE_NAME}`
  const description = describeLegalAct({ seo, locale, textOpen })
  // A person-marked act, or one whose signal could not be read (legislation-plan.md §12): the full closed head, with
  // no canonical, alternates, JSON-LD or social tags of its own; the site's static image stays.
  if (!seo.indexable) return buildRouteHead({ siteUrl, path, locale, title, description, indexable: false, social: false })
  const indexable = !isLegalActPageVariant(search)
  const canonical = localizedPageUrl({ siteUrl, path, locale })
  const actNodeId = `${localizedPageUrl({ siteUrl, path, locale: 'ro' })}#act`

  // Only one issuer the page names: never „Mai mulți emitenți" or „Act internațional" as an organisation.
  const issuer = seo.issuerNamed ? issuerOf(seo) : null
  const legalForce = legalForceOf(seo.status)

  // The law itself is one node, the same on both pages: named as it is cited, with its subject; a code's everyday name
  // stands beside it. The Constitution's citation is a document number, so its everyday name is its name.
  const cited = citedName(seo, textOpen, translate)
  const knownAs = seo.knownAs === null ? null : translate(seo.knownAs)
  const actName = knownAs !== null && name === knownAs ? knownAs : cutSubject(seo.subject !== null ? `${cited} ${seo.subject}` : cited, LEGISLATION_NAME_MAX_LENGTH)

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
              name: actName,
              ...(knownAs !== null && knownAs !== actName ? { alternateName: knownAs } : {}),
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
