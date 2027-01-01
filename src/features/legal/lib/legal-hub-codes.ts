import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'

/**
 * The codes and basic laws on the legislation hub (spec docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md;
 * owner, 28–29 November 2026): the 16 acts, curated here, and the state of each one's text, read live from what the
 * server serves, so the band follows the server as texts land.
 *
 * The list also gives these acts their everyday name in the page's head (`knownAs`) and, through it, the page's quoting
 * tool for agents (owner, 1 January 2027): an act added here gets both, as far as its signal and its citation allow.
 */

export type HubCode = {
  /**
   * The act page's id (dev API, 28 November 2026; checked by legislation-prod on serving, 29 November 2026). From
   * generation 6 (owner, 29 November 2026: "One act, six codes", WMKP) each code's texts live on the law that adopted
   * it, so criminal procedure and customs are the law acts 25374 and 207202, no longer the doc acts 25377 and 207198.
   */
  readonly actId: string
  /** The everyday name a reader looks for. */
  readonly name: MessageDescriptor
  /**
   * The act behind the name, as cited, translated with its number kept („Legea nr. {reference}"). The Constitution's
   * is a sentence: the layer serves it as „Doc nr. 47355".
   */
  readonly citation: MessageDescriptor
  /**
   * The citation the layer serves for `actId` (`displayCitation`). The act page takes the name only while the two agree:
   * ids have moved before, and no act may carry the name of another.
   */
  readonly servedAs: string
}

const law = (reference: string) => ({ citation: msg`Legea nr. ${reference}`, servedAs: `Legea nr. ${reference}` })
const ordinance = (reference: string) => ({ citation: msg`OUG nr. ${reference}`, servedAs: `OUG nr. ${reference}` })

/** The six a reader looks for first; the rest open with „Arată toate". */
export const HUB_CODES_SHOWN_FIRST = 6

/** In the band's order: the six first, then the other codes, then the laws people call codes. */
export const HUB_CODES: readonly HubCode[] = [
  { actId: '185829', name: msg`Constituția României`, citation: msg`1991, revizuită în 2003`, servedAs: 'Doc nr. 47355' },
  { actId: '33629', name: msg`Codul civil`, ...law('287/2009') },
  { actId: '6753', name: msg`Codul penal`, ...law('286/2009') },
  { actId: '66150', name: msg`Codul fiscal`, ...law('227/2015') },
  { actId: '32323', name: msg`Codul muncii`, ...law('53/2003') },
  { actId: '99147', name: msg`Codul administrativ`, ...ordinance('57/2019') },
  { actId: '25405', name: msg`Codul de procedură civilă`, ...law('134/2010') },
  { actId: '25374', name: msg`Codul de procedură penală`, ...law('135/2010') },
  { actId: '65111', name: msg`Codul de procedură fiscală`, ...law('207/2015') },
  { actId: '207202', name: msg`Codul vamal`, ...law('86/2006') },
  { actId: '157642', name: msg`Codul silvic`, ...law('331/2024') },
  { actId: '56661', name: msg`Legea insolvenței`, ...law('85/2014') },
  { actId: '179881', name: msg`Circulația pe drumurile publice`, ...ordinance('195/2002') },
  { actId: '140146', name: msg`Legea învățământului preuniversitar`, ...law('198/2023') },
  { actId: '140148', name: msg`Legea învățământului superior`, ...law('199/2023') },
  { actId: '195373', name: msg`Legea contenciosului administrativ`, ...law('554/2004') },
]

/**
 * The Portal lists versions newer than the newest one served here (the act's notice of kind `newer_version_not_served`;
 * owner, 9 December 2026, option B). `date` is the newest listed one's day, null when the server gives none or one the
 * calendar does not have: the mark is then shown without it.
 */
export type NewerOnPortal = { readonly date: string | null }

/** What the server serves for one act, as far as its text goes. */
export type ServedText = {
  readonly canonicalDocumentId: string | null
  readonly newerNotAvailable: number
  readonly versionDate: string | null
  /** Absent when the server sends no such notice, or none the band can read. */
  readonly newerOnPortal?: NewerOnPortal
  /**
   * The newest form that has text, when the latest form has none (`defaultBasis: latest_not_available`): the act page
   * shows it, saying it is not the current version. Absent otherwise, and when no form has text.
   */
  readonly latestReadableDocumentId?: string
}

/** An act whose page shows an older form, and that form: what the band dates in its second read. */
export type HubCodeForm = { readonly actId: string; readonly documentId: string }

export type CodeTextState =
  /**
   * The canonical text is here, dated by its form: the name links to the act page. Not called current: the Portal may
   * list newer consolidations that have no form here (LEG-Z3MP), so the row says the form's date (owner, 29 November
   * 2026: "Show the text's date"). When the server's notice says the Portal does, `newerOnPortal` carries it, for the
   * row's quiet mark (owner, 9 December 2026); only in this state, as on the act page, which shows the notice only when
   * no newer form is held without text (legislation-prod). A count of forms without text beside a current canonical is
   * of same-day forms ranked below it (server SDL): the act page shows the canonical as current, and so does the row.
   */
  | { readonly kind: 'dated'; readonly date: string; readonly newerOnPortal?: NewerOnPortal }
  /**
   * The latest form has no text yet, so the act page shows the newest form that has one and says it is not the current
   * version. The name links to it (owner, 13 December 2026: "Link all 16"), and the row says what the page says: the
   * form's date when its read answered, and that it is not the current version.
   */
  | { readonly kind: 'older'; readonly date: string | null }
  /** The server names no form with text (none has any, or no form is known): the act page has none to show, so no link. */
  | { readonly kind: 'missing' }
  /** The act did not come back: no link, no claim. */
  | { readonly kind: 'unknown' }

/** The row's state; `olderDate` is the date read for the older form the act page shows, when there is one. */
export function codeTextState(served: ServedText | null | undefined, olderDate: string | null = null): CodeTextState {
  if (served === null || served === undefined) return { kind: 'unknown' }
  if (served.canonicalDocumentId !== null && served.versionDate !== null) {
    const date = served.versionDate
    return served.newerOnPortal ? { kind: 'dated', date, newerOnPortal: served.newerOnPortal } : { kind: 'dated', date }
  }
  if (served.latestReadableDocumentId !== undefined) return { kind: 'older', date: olderDate }
  return { kind: 'missing' }
}

/** A row links to its act page when that page shows a text: the current one, or an older one it says is not current. */
export function linksToActPage(state: CodeTextState | null): boolean {
  return state?.kind === 'dated' || state?.kind === 'older'
}

/** How many rows link; null while any act's state is unknown, so the band claims no count it cannot back. */
export function linkedCount(states: readonly CodeTextState[]): number | null {
  if (states.some((state) => state.kind === 'unknown')) return null
  return states.filter(linksToActPage).length
}

/** The acts, in the band's order, whose page shows an older form, with that form. */
export function olderForms(served: ReadonlyMap<string, ServedText | null>): HubCodeForm[] {
  return HUB_CODES.flatMap((code) => {
    const documentId = served.get(code.actId)?.latestReadableDocumentId
    return documentId === undefined ? [] : [{ actId: code.actId, documentId }]
  })
}
