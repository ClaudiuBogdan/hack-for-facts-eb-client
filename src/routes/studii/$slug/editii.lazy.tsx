import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyEditionsPage } from '@/features/studies/components/study-editions-page'
import { toStudyLocale } from '@/features/studies/lib/study-page-loader'

export const Route = createLazyFileRoute('/studii/$slug/editii')({
  component: StudyEditionsRoutePage,
})

function StudyEditionsRoutePage() {
  const data = Route.useLoaderData()
  const { locale } = Route.useRouteContext()
  return <StudyEditionsPage data={data} readerLocale={toStudyLocale(locale)} />
}
