/**
 * The codes and basic laws on the legislation hub (spec docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md;
 * owner, 28–29 November 2026): the 16 acts, curated here, and the state of each one's text, read live.
 */

export type CodeEntry = {
  /**
   * The act page's id (dev API, 28 November 2026; checked by legislation-prod on serving, 29 November 2026). For
   * the criminal-procedure and customs codes it is the code's own act, not the law that adopted it: 25377 and
   * 207198 carry the code's versions, 25374 and 207202 only a few early ones.
   */
  readonly actId: string
  /** The everyday name a reader looks for. */
  readonly name: string
  /** The act behind the name. The Constitution's is written here: the layer serves it as „Doc nr. 47355". */
  readonly citation: string
}

/** The six a reader looks for first; the rest open with „Arată toate". */
export const CODES_SHOWN_FIRST = 6

/** In the band's order: the six first, then the other codes, then the laws people call codes. */
export const CODES: readonly CodeEntry[] = [
  { actId: '185829', name: 'Constituția României', citation: '1991, revizuită în 2003' },
  { actId: '33629', name: 'Codul civil', citation: 'Legea nr. 287/2009' },
  { actId: '6753', name: 'Codul penal', citation: 'Legea nr. 286/2009' },
  { actId: '66150', name: 'Codul fiscal', citation: 'Legea nr. 227/2015' },
  { actId: '32323', name: 'Codul muncii', citation: 'Legea nr. 53/2003' },
  { actId: '99147', name: 'Codul administrativ', citation: 'OUG nr. 57/2019' },
  { actId: '25405', name: 'Codul de procedură civilă', citation: 'Legea nr. 134/2010' },
  { actId: '25377', name: 'Codul de procedură penală', citation: 'Legea nr. 135/2010' },
  { actId: '65111', name: 'Codul de procedură fiscală', citation: 'Legea nr. 207/2015' },
  { actId: '207198', name: 'Codul vamal', citation: 'Legea nr. 86/2006' },
  { actId: '157642', name: 'Codul silvic', citation: 'Legea nr. 331/2024' },
  { actId: '56661', name: 'Legea insolvenței', citation: 'Legea nr. 85/2014' },
  { actId: '179881', name: 'Circulația pe drumurile publice', citation: 'OUG nr. 195/2002' },
  { actId: '140146', name: 'Legea învățământului preuniversitar', citation: 'Legea nr. 198/2023' },
  { actId: '140148', name: 'Legea învățământului superior', citation: 'Legea nr. 199/2023' },
  { actId: '195373', name: 'Legea contenciosului administrativ', citation: 'Legea nr. 554/2004' },
]

/** What the server serves for one act, as far as its text goes. */
export type ServedText = {
  readonly canonicalDocumentId: string | null
  readonly newerNotAvailable: number
  readonly versionDate: string | null
}

export type CodeTextState =
  /** The current text is here, dated: the name links to the act page. */
  | { readonly kind: 'current'; readonly date: string }
  /**
   * The current text is not here: no text at all, or only an earlier form. One state, because the act page of
   * either may show nothing (the Constitution's lists an earlier form yet renders none): no link (root, 29 November 2026).
   */
  | { readonly kind: 'missing' }
  /** The act did not come back: no link, no claim. */
  | { readonly kind: 'unknown' }

export function codeTextState(served: ServedText | null): CodeTextState {
  if (served === null) return { kind: 'unknown' }
  if (served.newerNotAvailable === 0 && served.canonicalDocumentId !== null && served.versionDate !== null) return { kind: 'current', date: served.versionDate }
  return { kind: 'missing' }
}

export function currentCount(states: readonly CodeTextState[]): number {
  return states.filter((state) => state.kind === 'current').length
}
