import { createFileRoute } from '@tanstack/react-router'
import { buildLegislationSectionHead } from '@/features/legal/seo/legislation-section-seo'
import { legalFinderSearchSchema } from '@/schemas/legal-search'

/**
 * The act finder — the `Caută` tab. The query and the filters live in the URL,
 * so a search is a shareable link. The page description says what the page
 * offers (owner, 26 November 2026): acts by number, by name and by words in
 * their text. Which of these an answer actually searched depends on the engine
 * that gave it, and each answer says so itself.
 */
export const Route = createFileRoute('/legislation/search')({
  validateSearch: legalFinderSearchSchema,
  // Never stored by a shared cache, on every path (root, 25 November 2026; CACHE-001): the page renders in the
  // reader's language from their cookie, and the CDN does not key on `Vary: Cookie`.
  headers: () => ({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  head: ({ match }) => buildLegislationSectionHead({ section: 'search', locale: match.context.locale, siteUrl: match.context.siteUrl, search: match.search as Record<string, unknown> }),
})
