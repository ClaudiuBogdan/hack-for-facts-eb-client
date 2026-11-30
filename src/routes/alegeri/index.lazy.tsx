import { createLazyFileRoute } from '@tanstack/react-router'
import { ElectionsFrontDoorPage } from '@/features/elections/front-door/components/elections-front-door-page'

export const Route = createLazyFileRoute('/alegeri/')({
  component: ElectionsFrontDoorRoutePage,
})

function ElectionsFrontDoorRoutePage() {
  const { events, mandates, parties } = Route.useLoaderData()
  return (
    <ElectionsFrontDoorPage
      {...(events ? { initialEvents: events } : {})}
      {...(mandates ? { initialMandates: mandates } : {})}
      {...(parties ? { initialParties: parties } : {})}
    />
  )
}
