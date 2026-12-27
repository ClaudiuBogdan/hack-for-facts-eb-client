import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentStenogramePage, StenogrameSourceLine } from '@/features/parliament/components/parliament-stenograme-page'

export const Route = createLazyFileRoute('/parlament/_lists/stenograme/')({
  component: RouteComponent,
})

function RouteComponent() {
  const search = Route.useSearch()
  const { transcriptsDue } = Route.useLoaderData()
  return (
    <ParliamentListFrame section="stenograme" source={<StenogrameSourceLine />}>
      <ParliamentStenogramePage search={search} transcriptsDue={transcriptsDue} />
    </ParliamentListFrame>
  )
}
