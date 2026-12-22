import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { readRequestOrigin } from '@/lib/ssr/page-response'
import { parseStudyExplorerSearch } from '@/features/studies/lib/studies-route-contract'
import { studyRouteHead } from '@/features/studies/lib/study-route-head'
import type { StudySlug } from '@/features/studies/registry/study-index'

/**
 * `/studii/$slug/exploreaza` — „Cum arată situația în localitatea mea?". The
 * selection lives in the address (`?siruta=…&compara=…`), so a link shares it;
 * a selection is a view-state variant and is not indexed (D1).
 */
export const Route = createFileRoute('/studii/$slug/exploreaza')({
  ssr: true,
  validateSearch: parseStudyExplorerSearch,
  loaderDeps: ({ search }) => ({ siruta: search.siruta, lang: search.lang }),
  loader: async ({ context, deps }) => {
    const [{ loadStudyPage }, requestSiteUrl] = await Promise.all([
      import('@/features/studies/lib/study-page-loader'),
      Promise.resolve()
        .then(() => readRequestOrigin())
        .catch(() => undefined),
    ])
    const page = await loadStudyPage({ slug: context.studySlug as StudySlug, locale: context.locale, kind: 'explorer' })
    if (page.study.pages.play && !page.study.pages.explorer) {
      throw redirect({ to: '/studii/$slug/play', params: { slug: page.study.slug }, search: { loc: deps.siruta, lang: deps.lang }, replace: true })
    }
    if (!page.study.pages.explorer) throw notFound()
    return { ...page, requestSiteUrl }
  },
  head: ({ loaderData, match }) => studyRouteHead({ loaderData, locale: match.context.locale, kind: 'explorer', search: match.search }),
})
