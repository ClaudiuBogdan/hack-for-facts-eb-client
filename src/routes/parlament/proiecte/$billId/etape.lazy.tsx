import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { BillStagesTab } from '@/features/parliament/components/bill-stages-tab'
import { BillTabPage } from '@/features/parliament/components/bill-tab-page'
import { billStagesViewSearch, DEFAULT_BILL_STAGES_VIEW } from '@/features/parliament/lib/bill-stages-view'

export const Route = createLazyFileRoute('/parlament/proiecte/$billId/etape')({
  component: ParliamentBillEtapeRoutePage,
})

function ParliamentBillEtapeRoutePage() {
  const { billId } = Route.useParams()
  const { vedere } = Route.useSearch()
  const navigate = useNavigate({ from: '/parlament/proiecte/$billId/etape' })

  return (
    <BillTabPage
      billId={billId}
      render={(bill) => (
        <BillStagesTab
          bill={bill}
          view={vedere ?? DEFAULT_BILL_STAGES_VIEW}
          onViewChange={(view) => {
            void navigate({ search: billStagesViewSearch(view), replace: true })
          }}
        />
      )}
    />
  )
}
