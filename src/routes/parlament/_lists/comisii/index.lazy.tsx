import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentCommitteesPage } from '@/features/parliament/components/parliament-committees-page'

export const Route = createLazyFileRoute('/parlament/_lists/comisii/')({
  component: CommitteesRoute,
})

function CommitteesRoute() {
  return (
    <ParliamentListFrame section="comisii">
      <ParliamentCommitteesPage search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
