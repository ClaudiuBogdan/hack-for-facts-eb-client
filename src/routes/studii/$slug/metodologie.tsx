import { createFileRoute, notFound } from '@tanstack/react-router'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

/** `/studii/$slug/metodologie` — the study's sources, definitions, claims and downloads. */
export const Route = createFileRoute('/studii/$slug/metodologie')({
  ssr: true,
  loader: async ({ context }) => {
    const { loadStudyPage } = await import('@/features/studies/lib/study-page-loader')
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'methodology' })
    if (!page.study.pages.methodology) throw notFound()
    return page
  },
  headers: ({ loaderData }) =>
    loaderData?.study.status === 'published'
      ? createPublicPageCacheHeaders({ canonicalHtml: true, sharedMaxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 })
      : {},
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, kind: 'methodology', search: match.search }),
})
