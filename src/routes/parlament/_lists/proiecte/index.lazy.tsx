import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { BillsStagesList } from '@/features/parliament/components/bills-stages-list'
import { BillsSourceLine } from '@/features/parliament/components/bills-stages-rows'

export const Route = createLazyFileRoute('/parlament/_lists/proiecte/')({
  component: BillsListRoute,
})

function BillsListRoute() {
  return (
    <ParliamentListFrame section="proiecte" source={<BillsSourceLine />}>
      <BillsStagesList search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
