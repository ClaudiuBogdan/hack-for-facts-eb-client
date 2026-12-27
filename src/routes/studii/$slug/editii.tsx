import { createFileRoute } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

/** `/studii/$slug/editii` — the study's editions and corrections, newest first. */
export const Route = createFileRoute('/studii/$slug/editii')({
  ssr: true,
  loader: async ({ context }) => {
    const { loadStudyPage } = await import('@/features/studies/lib/study-page-loader')
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'editions' })
    return page
  },
  headers: ({ loaderData }) =>
    loaderData?.study.status === 'published'
      ? createPublicPageCacheHeaders({ canonicalHtml: true, sharedMaxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 })
      : {},
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, kind: 'editions', search: match.search }),
})
