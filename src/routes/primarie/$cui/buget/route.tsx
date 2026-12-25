import { createFileRoute, notFound, Outlet } from '@tanstack/react-router'
import { CampaignProgressProvider } from '@/features/campaigns/buget/hooks/use-campaign-progress'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export const Route = createFileRoute('/primarie/$cui/buget')({
  ssr: true,
  // A city hall that does not exist has no pages: 404. Asked on the server only; in the browser the reader comes from
  // the city halls' list, and the table stays out of the page's code.
  beforeLoad: async ({ params }) => {
    if (!shouldBlockLoaderForSsr()) return
    const { isCampaignCityHall } = await import('@/features/campaigns/buget/utils/city-halls')
    if (!isCampaignCityHall(params.cui)) throw notFound()
  },
  component: PrimarieBudgetRouteLayout,
})

function PrimarieBudgetRouteLayout() {
  return (
    <CampaignProgressProvider>
      <Outlet />
    </CampaignProgressProvider>
  )
}
