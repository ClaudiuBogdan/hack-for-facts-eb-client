/**
 * A studies link keeps the reader's language and nothing else: `?lang=en`
 * stays (the address alone decides the language, `src/routes/__root.tsx`),
 * any view state of the page being left is dropped. Pass it as a `<Link>`'s
 * `search`, as other sections do (`keepLanguage` in public-institutions).
 */
export const keepStudyLanguage = (previous: Record<string, unknown>): Record<string, unknown> =>
  previous.lang === 'en' || previous.lang === 'ro' ? { lang: previous.lang } : {}

/** The article's own anchors. No chapter anchor may take one of these. */
export const STUDY_ARTICLE_ANCHOR = {
  /** The article: „Începutul studiului" and the reading progress measure it. */
  article: 'studiu',
  /** The contents list, which the reading bar links to without script. */
  contents: 'cuprins',
} as const

/** A plain primary click or a keyboard activation: the one case a page answers itself (opening a card) instead of following the link. */
export function isPlainActivation(event: { readonly button: number; readonly metaKey: boolean; readonly ctrlKey: boolean; readonly shiftKey: boolean; readonly altKey: boolean }): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}
