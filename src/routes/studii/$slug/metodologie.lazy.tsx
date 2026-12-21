import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyView } from '@/features/studies/components/study-view'
import { preloadStudyPageForHydration } from '@/features/studies/lib/study-page-loader'

function Page() {
  const data = Route.useLoaderData()
  const { locale } = Route.useRouteContext()
  return <StudyView data={data} locale={locale} kind="methodology" />
}

export const Route = createLazyFileRoute('/studii/$slug/metodologie')({
  component: Object.assign(Page, { preload: () => preloadStudyPageForHydration('methodology') }),
})
