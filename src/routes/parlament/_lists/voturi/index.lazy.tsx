import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentVotesContent } from '@/features/parliament/components/parliament-votes-page'

export const Route = createLazyFileRoute('/parlament/_lists/voturi/')({
  component: VotesListRoute,
})

function VotesListRoute() {
  return (
    <ParliamentListFrame section="voturi">
      <ParliamentVotesContent search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
