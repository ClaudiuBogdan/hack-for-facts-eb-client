import { parseThemeShare } from '@/features/studies/lib/studies-route-contract'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

export const Route = createFileRoute('/studii/$slug/sinteza')({
  ssr: true,
  validateSearch: parseThemeShare,
  loader: async ({ context }) => {
    const [{ loadStudyPage }, requestSiteUrl] = await Promise.all([
      import('@/features/studies/lib/study-page-loader'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'visuals' })
    if (!page.study.pages.visuals) throw notFound()
    return { ...page, requestSiteUrl }
  },
  headers: ({ loaderData }) =>
    loaderData?.study.status === 'published'
      ? createPublicPageCacheHeaders({ canonicalHtml: true, sharedMaxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 })
      : {},
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, locale: match.context.locale, kind: 'visuals', search: match.search }),
})
