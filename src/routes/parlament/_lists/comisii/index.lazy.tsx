import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { CommitteesChambersList } from '@/features/parliament/components/committees-chambers-list'
import { CommitteesSourceLine } from '@/features/parliament/components/committees-list-controls'

export const Route = createLazyFileRoute('/parlament/_lists/comisii/')({
  component: CommitteesRoute,
})

function CommitteesRoute() {
  return (
    <ParliamentListFrame section="comisii" source={<CommitteesSourceLine />}>
      <CommitteesChambersList search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
