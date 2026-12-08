import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyExplorerPage } from '@/features/studies/components/study-explorer-page'
import { toStudyLocale } from '@/features/studies/lib/study-page-loader'

export const Route = createLazyFileRoute('/studii/$slug/exploreaza')({
  component: StudyExplorerRoutePage,
})

function StudyExplorerRoutePage() {
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const { locale } = Route.useRouteContext()
  return <StudyExplorerPage data={data} readerLocale={toStudyLocale(locale)} search={search} />
}
