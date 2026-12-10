import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { VotesRegisterPage } from '@/features/parliament/components/votes-register-page'
import { VotesRegisterSource } from '@/features/parliament/components/votes-register-source'

export const Route = createLazyFileRoute('/parlament/_lists/voturi/')({
  component: VotesListRoute,
})

function VotesListRoute() {
  return (
    <ParliamentListFrame section="voturi" source={<VotesRegisterSource />}>
      <VotesRegisterPage search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
