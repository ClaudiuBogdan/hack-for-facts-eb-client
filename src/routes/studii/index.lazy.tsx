import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyCataloguePage } from '@/features/studies/components/study-catalogue-page'
import { toStudyLocale } from '@/features/studies/lib/study-page-loader'

export const Route = createLazyFileRoute('/studii/')({
  component: StudyCatalogueRoutePage,
})

function StudyCatalogueRoutePage() {
  const { studies } = Route.useLoaderData()
  const { locale } = Route.useRouteContext()
  return <StudyCataloguePage studies={studies} locale={toStudyLocale(locale)} />
}
