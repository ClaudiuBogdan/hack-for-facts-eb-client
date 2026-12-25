/** Shared by the HTML head and the server registry. Bump when a card's pixels change. `card`: the ready-made ones (`share-cards.ts`). */
export const SHARE_IMAGE_VERSIONS = { card: 2, map: 1, company: 4, entity: 5, 'national-budget': 4, pnrr: 4, 'legal-act': 3, 'ins-dataset': 2, 'ins-place': 1, vote: 2, bill: 1, enterprise: 1 } as const

/**
 * A share image's language from the page's own URL (`?lang=en`), never from the request's language, which a cookie can
 * set (owner, 3 Dec 2026: Romanian by default, English only when the URL says so). `search` is the route's full search,
 * the root's `lang` merged in.
 */
export function shareImageLang(search: unknown): 'en' | undefined {
  return typeof search === 'object' && search !== null && (search as { readonly lang?: unknown }).lang === 'en' ? 'en' : undefined
}
