import { createLazyFileRoute } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentBillsContent } from '@/features/parliament/components/parliament-bills-content'

export const Route = createLazyFileRoute('/parlament/_lists/proiecte/')({
  component: BillsListRoute,
})

function BillsListRoute() {
  return (
    <ParliamentListFrame section="proiecte">
      <ParliamentBillsContent search={Route.useSearch()} />
    </ParliamentListFrame>
  )
}
