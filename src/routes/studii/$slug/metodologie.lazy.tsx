import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyMethodologyPage } from '@/features/studies/components/study-methodology-page'
import { toStudyLocale } from '@/features/studies/lib/study-page-loader'

export const Route = createLazyFileRoute('/studii/$slug/metodologie')({
  component: StudyMethodologyRoutePage,
})

function StudyMethodologyRoutePage() {
  const data = Route.useLoaderData()
  const { locale } = Route.useRouteContext()
  return <StudyMethodologyPage data={data} readerLocale={toStudyLocale(locale)} />
}
