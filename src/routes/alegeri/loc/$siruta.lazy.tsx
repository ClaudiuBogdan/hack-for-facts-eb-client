import { createLazyFileRoute } from '@tanstack/react-router'
import { PlacePage } from '@/features/elections/place/components/place-page'

export const Route = createLazyFileRoute('/alegeri/loc/$siruta')({
  component: ElectionsPlaceRoutePage,
})

function ElectionsPlaceRoutePage() {
  const { siruta } = Route.useParams()
  const data = Route.useLoaderData()
  // The server's reads seed the page only for the place they were read for.
  const same = data.siruta === siruta
  return (
    <PlacePage
      key={siruta}
      siruta={siruta}
      {...(same && data.identity ? { initialIdentity: data.identity } : {})}
      {...(same && data.turnouts ? { initialTurnouts: data.turnouts } : {})}
      {...(same && data.leads ? { leads: data.leads } : {})}
    />
  )
}
