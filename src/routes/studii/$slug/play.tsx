import { parseStudyPlaySearch } from '@/features/studies/lib/studies-route-contract'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

export const Route = createFileRoute('/studii/$slug/play')({
  ssr: true,
  validateSearch: parseStudyPlaySearch,
  loader: async ({ context }) => {
    const [{ loadStudyPage }, requestSiteUrl] = await Promise.all([
      import('@/features/studies/lib/study-page-loader'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'play' })
    if (!page.study.pages.play) throw notFound()
    return { ...page, requestSiteUrl }
  },
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, locale: match.context.locale, kind: 'play', search: match.search }),
})
