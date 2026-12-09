import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'

/**
 * The codes and basic laws on the legislation hub (spec docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md;
 * owner, 28–29 November 2026): the 16 acts, curated here, and the state of each one's text, read live from what the
 * server serves, so the band follows the server as texts land.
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
}

const law = (reference: string): MessageDescriptor => msg`Legea nr. ${reference}`
const ordinance = (reference: string): MessageDescriptor => msg`OUG nr. ${reference}`

/** The six a reader looks for first; the rest open with „Arată toate". */
export const HUB_CODES_SHOWN_FIRST = 6

/** In the band's order: the six first, then the other codes, then the laws people call codes. */
export const HUB_CODES: readonly HubCode[] = [
  { actId: '185829', name: msg`Constituția României`, citation: msg`1991, revizuită în 2003` },
  { actId: '33629', name: msg`Codul civil`, citation: law('287/2009') },
  { actId: '6753', name: msg`Codul penal`, citation: law('286/2009') },
  { actId: '66150', name: msg`Codul fiscal`, citation: law('227/2015') },
  { actId: '32323', name: msg`Codul muncii`, citation: law('53/2003') },
  { actId: '99147', name: msg`Codul administrativ`, citation: ordinance('57/2019') },
  { actId: '25405', name: msg`Codul de procedură civilă`, citation: law('134/2010') },
  { actId: '25374', name: msg`Codul de procedură penală`, citation: law('135/2010') },
  { actId: '65111', name: msg`Codul de procedură fiscală`, citation: law('207/2015') },
  { actId: '207202', name: msg`Codul vamal`, citation: law('86/2006') },
  { actId: '157642', name: msg`Codul silvic`, citation: law('331/2024') },
  { actId: '56661', name: msg`Legea insolvenței`, citation: law('85/2014') },
  { actId: '179881', name: msg`Circulația pe drumurile publice`, citation: ordinance('195/2002') },
  { actId: '140146', name: msg`Legea învățământului preuniversitar`, citation: law('198/2023') },
  { actId: '140148', name: msg`Legea învățământului superior`, citation: law('199/2023') },
  { actId: '195373', name: msg`Legea contenciosului administrativ`, citation: law('554/2004') },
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
}

export type CodeTextState =
  /**
   * A text is here, dated by its form: the name links to the act page. Not called current: the Portal may list newer
   * consolidations that have no form here (LEG-Z3MP), so the row says the form's date (owner, 29 November 2026: "Show
   * the text's date"). When the server's notice says the Portal does, `newerOnPortal` carries it, for the row's quiet
   * mark (owner, 9 December 2026); only in this state, as on the act page, which shows the notice only when no newer
   * form is held without text (legislation-prod).
   */
  | { readonly kind: 'dated'; readonly date: string; readonly newerOnPortal?: NewerOnPortal }
  /**
   * The current text is not here: no text at all, or only an earlier form. One state, because the act page of either
   * may show nothing (the Constitution's lists an earlier form yet renders none). No link (root, 29 November 2026: no
   * code may link to a wrong or empty act page).
   */
  | { readonly kind: 'missing' }
  /** The act did not come back: no link, no claim. */
  | { readonly kind: 'unknown' }

export function codeTextState(served: ServedText | null | undefined): CodeTextState {
  if (served === null || served === undefined) return { kind: 'unknown' }
  if (served.newerNotAvailable === 0 && served.canonicalDocumentId !== null && served.versionDate !== null) {
    const date = served.versionDate
    return served.newerOnPortal ? { kind: 'dated', date, newerOnPortal: served.newerOnPortal } : { kind: 'dated', date }
  }
  return { kind: 'missing' }
}

/** How many have a dated text here; null while any act's state is unknown, so the band claims no count it cannot back. */
export function datedCount(states: readonly CodeTextState[]): number | null {
  if (states.some((state) => state.kind === 'unknown')) return null
  return states.filter((state) => state.kind === 'dated').length
}
