import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyArticlePage } from '@/features/studies/components/study-article-page'
import { preloadArticleForHydration, toStudyLocale } from '@/features/studies/lib/study-page-loader'

function StudyArticleRoutePage() {
  const data = Route.useLoaderData()
  const { locale } = Route.useRouteContext()
  return <StudyArticlePage data={data} readerLocale={toStudyLocale(locale)} />
}

/**
 * The router waits for a route's components to `preload` before it hydrates a
 * server-rendered page, and it does not run loaders then: this loads the
 * chapters' prose and the figures the server rendered, so hydration never
 * suspends on them (docs/studies/README.md).
 */
const component = Object.assign(StudyArticleRoutePage, { preload: preloadArticleForHydration })

export const Route = createLazyFileRoute('/studii/$slug/')({
  component,
})
