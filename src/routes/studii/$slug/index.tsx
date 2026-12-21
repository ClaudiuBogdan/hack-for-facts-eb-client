import { parseChapterShare } from '@/features/studies/lib/studies-route-contract'
import { createFileRoute } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

/**
 * `/studii/$slug` — a study's article: every chapter on one page, each at its
 * own anchor (`#romania-metropolitana`). The prose, claims and static figures
 * are bundled with the build and rendered on the server; interactive figures
 * load in the browser as they scroll into view (`docs/studies/README.md`).
 */
export const Route = createFileRoute('/studii/$slug/')({
  ssr: true,
  validateSearch: parseChapterShare,
  loader: async ({ context }) => {
    const [{ loadStudyPage }, requestSiteUrl] = await Promise.all([
      import('@/features/studies/lib/study-page-loader'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'article' })
    return { ...page, requestSiteUrl }
  },
  headers: ({ loaderData }) =>
    loaderData?.study.status === 'published'
      ? createPublicPageCacheHeaders({ canonicalHtml: true, sharedMaxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 })
      : {},
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, locale: match.context.locale, kind: 'article', search: match.search }),
})
