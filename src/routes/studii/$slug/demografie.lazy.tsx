import { createLazyFileRoute } from '@tanstack/react-router'
import { StudyView } from '@/features/studies/components/study-view'
import { preloadStudyPageForHydration } from '@/features/studies/lib/study-page-loader'

function Page() {
  const data = Route.useLoaderData()
  const { locale } = Route.useRouteContext()
  return <StudyView data={data} locale={locale} kind="demography" />
}

export const Route = createLazyFileRoute('/studii/$slug/demografie')({
  component: Object.assign(Page, { preload: () => preloadStudyPageForHydration('demography') }),
})
