import { parseStudyPlaySearch } from '@/features/studies/lib/studies-route-contract'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

export const Route = createFileRoute('/studii/$slug/play')({
  ssr: true,
  validateSearch: parseStudyPlaySearch,
  loader: async ({ context }) => {
    const { loadStudyPage } = await import('@/features/studies/lib/study-page-loader')
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'play' })
    if (!page.study.pages.play) throw notFound()
    return page
  },
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, siteUrl: match.context.siteUrl, locale: match.context.locale, kind: 'play', search: match.search }),
})
