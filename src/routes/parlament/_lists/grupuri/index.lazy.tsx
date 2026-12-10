import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentMembersListPage, ParliamentMembersListSource } from '@/features/parliament/components/parliament-members-list-page'

export const Route = createLazyFileRoute('/parlament/_lists/grupuri/')({
  component: MembersListRoute,
})

function MembersListRoute() {
  return (
    <ParliamentListFrame section="grupuri" source={<ParliamentMembersListSource />}>
      <ParliamentMembersListPage search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
