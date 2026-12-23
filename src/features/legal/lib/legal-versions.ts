import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import {
  LEGAL_UNOFFICIAL_CONSOLIDATION_CAVEAT,
  type LegalActDetail,
  type LegalActDocumentVersion,
  type LegalDocument,
} from '@/schemas/legal'
import { formatLegalDate } from './legal-format'
import type { LegalServedForm } from './tldf/schemas'

/**
 * Version facts shared by the versions band, the version selector and the
 * reader. A `documentId` is OPAQUE: a numeric Portal page id on the legacy
 * source, `f<form_id>` on legal_v2. Nothing here parses it.
 */

/** A document expression, from the version list or the canonical slot. */
type VersionLike = Pick<
  LegalActDocumentVersion,
  'versionKind' | 'caveat' | 'portalLabelRaw' | 'portalLabelDate'
>

/** Our names for the kinds of a version (not the Portal's quoted labels, which stay as the Portal wrote them). */
const VERSION_KIND: Readonly<Record<string, MessageDescriptor>> = {
  original: msg`forma publicată`,
  corp: msg`corpul actului`,
  republicare: msg`republicare`,
  'stub-header': msg`antetul actului`,
  consolidare: msg`formă consolidată neoficială`,
}

/** A version kind's name in the page's language, asked of the catalogue when read; an unknown kind shows as served. */
export function versionKindLabel(kind: string): string {
  const message = Object.prototype.hasOwnProperty.call(VERSION_KIND, kind) ? VERSION_KIND[kind] : undefined
  return message ? i18n._(message) : kind
}

/**
 * A consolidation — the Portal's unofficial, informative text (LEG-X3AV).
 * legal_v2 marks every one with the caveat; the kind alone also counts, so a
 * consolidation is never shown unlabelled because a field came back null.
 */
export function isConsolidationVersion(doc: VersionLike): boolean {
  return (
    doc.caveat === LEGAL_UNOFFICIAL_CONSOLIDATION_CAVEAT ||
    doc.versionKind === 'consolidare'
  )
}

/** What decides whether a version can be opened; the head's subject read asks the same of the server's rows. */
export type OpenableVersion = {
  readonly versionKind: string
  readonly readable: boolean | null
  readonly render: { readonly renderStatus: string } | null
}

/**
 * The text of this expression can be read here: its render is served, and on
 * legal_v2 the form is readable (`readable` is null on the legacy source).
 */
export function isReadableVersion(doc: Pick<OpenableVersion, 'readable' | 'render'>): boolean {
  return doc.render?.renderStatus === 'served' && doc.readable !== false
}

/**
 * A reading target for the version selector: readable, and not a header
 * stub (header-only, never a reading target — design
 * `version-cluster-consolidation.md`).
 */
export function isSelectableVersion(doc: OpenableVersion): boolean {
  return isReadableVersion(doc) && doc.versionKind !== 'stub-header'
}

/** The date a version is listed by: its version date, else its first publication. */
export function versionDateOf(doc: Pick<LegalActDocumentVersion, 'versionDate' | 'firstPublicationDate'>): string | null {
  return doc.versionDate ?? doc.firstPublicationDate
}

/**
 * The date a version is NAMED and ORDERED by. A consolidation goes by the date of the Portal's own note
 * (`portalLabelDate`): that is the date its text reflects, the one a reader sets against the date they ask about
 * (LEG-X3AV), and the server's own ordering date for consolidations (on the production snapshot of 26 November 2026
 * every consolidation has one, equal to its ordering date). Should a load ever serve a consolidation without it, the
 * version's own date stands in, so it still has a name and a place in the list (the legislation session's ruling,
 * 26 November 2026). Any other version goes by its own date.
 */
export function listedVersionDate(doc: VersionLike & Pick<LegalActDocumentVersion, 'versionDate' | 'firstPublicationDate'>): string | null {
  return (isConsolidationVersion(doc) ? doc.portalLabelDate : null) ?? versionDateOf(doc)
}

/** The shown version's date, by the same rule: the Portal's for a consolidation, else its own or its listed version's. */
export function shownVersionDate(
  act: Pick<LegalActDetail, 'documents'>,
  shown: ShownVersion,
): string | null {
  if (isConsolidationVersion(shown) && shown.portalLabelDate !== null) return shown.portalLabelDate
  if (shown.versionDate !== null) return shown.versionDate
  const listed = act.documents.find((doc) => doc.documentId === shown.documentId)
  return listed === undefined ? null : versionDateOf(listed)
}

/** A version's name in one line: the date it is named by, then its kind. */
export function versionName(kind: string, date: string | null, locale: string): string {
  return date === null
    ? versionKindLabel(kind)
    : `${formatLegalDate(date, locale)}, ${versionKindLabel(kind)}`
}

/**
 * Newest first, by the date each version is named by (`listedVersionDate`), so a list and the names in it cannot
 * disagree; undated rows sink to the end rather than faking an epoch.
 */
export function orderVersionsNewestFirst(
  documents: readonly LegalActDocumentVersion[],
): LegalActDocumentVersion[] {
  return [...documents].sort((a, b) => {
    const aDate = listedVersionDate(a)
    const bDate = listedVersionDate(b)
    if (aDate === null && bDate === null) return 0
    if (aDate === null) return 1
    if (bDate === null) return -1
    return bDate.localeCompare(aDate)
  })
}

/** An old numeric Portal page id, as shipped `?doc=` links carry. */
export function isPortalPageId(documentId: string): boolean {
  return /^[1-9]\d*$/.test(documentId)
}

/**
 * How a `?doc=` value resolves against this act's versions:
 *
 *  - `own` — one of `act.documents`;
 *  - `probe` — an old page id on legal_v2: the server resolves it
 *    (`LegalAct.resolveDocument`, act-scoped), and the reader accepts the
 *    answer only if the form it names is one of this act's versions;
 *  - `foreign` — not this act's; refused (I-17).
 */
export type DocOverrideResolution =
  | { readonly kind: 'own'; readonly documentId: string }
  | { readonly kind: 'probe'; readonly documentId: string }
  | { readonly kind: 'foreign' }

export function resolveDocOverride(
  act: Pick<LegalActDetail, 'documents' | 'dataSource'>,
  docOverride: string,
): DocOverrideResolution {
  if (act.documents.some((doc) => doc.documentId === docOverride)) {
    return { kind: 'own', documentId: docOverride }
  }
  if (act.dataSource !== 'legal_v2' || !isPortalPageId(docOverride)) {
    return { kind: 'foreign' }
  }
  // The SERVER resolves an old page id (its route preference and binding
  // status decide which form a page shows — a client guess from the forms'
  // `sourceUrl` can pick another version). The answer is kept only when the
  // form it names is this act's.
  return { kind: 'probe', documentId: docOverride }
}

/** A version's facts the reader needs, from the list or the canonical slot. */
export type ShownVersion = Pick<
  LegalDocument,
  | 'documentId'
  | 'versionKind'
  | 'versionDate'
  | 'caveat'
  | 'portalLabelRaw'
  | 'portalLabelDate'
  | 'sourceUrl'
>

/** The version a document id names on this act, from its list or its canonical. */
export function findVersion(
  act: Pick<LegalActDetail, 'documents' | 'canonical'>,
  documentId: string | null,
): ShownVersion | null {
  if (documentId === null) return null
  const listed = act.documents.find((doc) => doc.documentId === documentId)
  if (listed !== undefined) return listed
  return act.canonical?.documentId === documentId ? act.canonical : null
}

/**
 * The Portal's own consolidation note for the banner's quote: the label as
 * written, with its date appended unless the label already carries that
 * year; "consolidarea din {date}" when only the date is filled; null when
 * neither is — the banner then drops the quoted sentence rather than quote
 * an empty note. The version date (`portal_order_date`) is never substituted:
 * it orders the Portal's list, it is not the Portal's note.
 */
export function portalConsolidationNote(
  doc: VersionLike,
  formatDate: (isoDate: string) => string,
): string | null {
  const raw = doc.portalLabelRaw?.trim() ?? ''
  const date = doc.portalLabelDate
  if (raw.length > 0) {
    if (date === null || raw.includes(date.slice(0, 4))) return raw
    return `${raw} ${formatDate(date)}`
  }
  return date === null ? null : `consolidarea din ${formatDate(date)}`
}

/**
 * The shown version with the render's `servedForm` laid over it: the REST
 * meta names the form whose text was actually served (legal_v2), so its
 * kind, caveat, label and source win; the version list fills the rest. With
 * no `servedForm` (legacy, mock) the listed version stands as it is.
 */
export function withServedForm(
  listed: ShownVersion | null,
  served: LegalServedForm | null,
): ShownVersion | null {
  if (served === null) return listed
  const documentId = served.documentId ?? listed?.documentId
  if (documentId === undefined) return listed
  return {
    documentId,
    versionKind: served.versionKind ?? listed?.versionKind ?? '',
    versionDate: served.versionDate ?? listed?.versionDate ?? null,
    caveat: served.caveat !== undefined ? served.caveat : (listed?.caveat ?? null),
    portalLabelRaw:
      served.portalLabelRaw !== undefined ? served.portalLabelRaw : (listed?.portalLabelRaw ?? null),
    portalLabelDate:
      served.portalLabelDate !== undefined
        ? served.portalLabelDate
        : (listed?.portalLabelDate ?? null),
    sourceUrl: served.sourceUrl ?? listed?.sourceUrl ?? null,
  }
}

/**
 * Why the act page reads the text it reads by default:
 *  - `canonical` — the current form (legacy canonical, or legal_v2 `current`);
 *  - `latest_available` — the latest form has no text, so the page shows the
 *    latest form that has one, which is NOT the current version;
 *  - `only_readable` — the server names no default and no latest available
 *    form (typically an original with no known date, which cannot be ordered
 *    against the other versions), but the list holds a readable version: its
 *    text is shown, saying its date is unknown;
 *  - `none` — no readable version at all.
 */
export type DefaultReadingBasis = 'canonical' | 'latest_available' | 'only_readable' | 'none'

/**
 * The text the act page reads by default, and whether it is CURRENT.
 *
 * legal_v2 follows the owner's `latest_any_kind` policy: the default is the
 * latest form of any kind. When that form has no text (`defaultBasis:
 * latest_not_available`) no form is current — `canonical` is null — and the
 * page shows `latestAvailableDocumentId`, the latest form that has text,
 * saying it is not the current version. When the server names neither, a
 * readable version in the list is still shown (originals first, undated
 * first): the page never says "no text" while it holds one. The legacy
 * source's canonical is always current.
 */
export function defaultReadingOf(
  act: Pick<
    LegalActDetail,
    'canonical' | 'defaultBasis' | 'latestAvailableDocumentId' | 'documents'
  >,
): {
  readonly documentId: string | null
  readonly current: boolean
  readonly basis: DefaultReadingBasis
} {
  if (act.canonical !== null) {
    return { documentId: act.canonical.documentId, current: true, basis: 'canonical' }
  }
  const fallback = act.latestAvailableDocumentId
  if (fallback !== null && act.documents.some((doc) => doc.documentId === fallback)) {
    return { documentId: fallback, current: false, basis: 'latest_available' }
  }
  const readable = act.documents.filter(isSelectableVersion)
  const rank = (doc: LegalActDocumentVersion) =>
    (doc.versionKind === 'original' ? 0 : 2) + (versionDateOf(doc) === null ? 0 : 1)
  const pick = [...readable].sort((a, b) => rank(a) - rank(b))[0]
  if (pick !== undefined) {
    return { documentId: pick.documentId, current: false, basis: 'only_readable' }
  }
  return { documentId: null, current: false, basis: 'none' }
}

/**
 * The newest form without text, only when it is certain (Codex, the warnings' round 2): the server's named form, else
 * the one unavailable form dated newest; null on a tie at the newest date, or when the server does not say the latest
 * form is unavailable. The act-page warnings name it and link its Portal page only through this.
 */
export function namedNewestUnavailable(
  act: Pick<LegalActDetail, 'defaultBasis' | 'documents' | 'latestDocumentId'>,
): LegalActDocumentVersion | null {
  if (act.defaultBasis !== 'latest_not_available') return null
  if (act.latestDocumentId !== null) return act.documents.find((doc) => doc.documentId === act.latestDocumentId) ?? null
  const unavailable = orderVersionsNewestFirst(act.documents).filter((doc) => !isReadableVersion(doc))
  const [first, second] = unavailable
  if (first === undefined) return null
  if (second !== undefined && listedVersionDate(second) === listedVersionDate(first)) return null
  return first
}

/**
 * The latest form, when it has no text (`latest_not_available`). The server
 * names it (`latestDocumentId`, the form its `latest_any_kind` rule picks,
 * same-day ties included); only when that field is null (an older server)
 * is it inferred as the newest listed version that is not readable. Null
 * when the server did not say the latest form is unavailable, or when the
 * list cannot name it.
 */
export function latestUnavailableVersion(
  act: Pick<LegalActDetail, 'defaultBasis' | 'documents' | 'latestDocumentId'>,
): LegalActDocumentVersion | null {
  if (act.defaultBasis !== 'latest_not_available') return null
  if (act.latestDocumentId !== null) {
    return act.documents.find((doc) => doc.documentId === act.latestDocumentId) ?? null
  }
  return orderVersionsNewestFirst(act.documents).find((doc) => !isReadableVersion(doc)) ?? null
}
