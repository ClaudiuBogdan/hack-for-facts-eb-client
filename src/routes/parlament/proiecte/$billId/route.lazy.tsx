import { createLazyFileRoute } from '@tanstack/react-router'
import { BillNotFoundPage, BillRouteLayout } from '@/features/parliament/components/bill-route-layout'

export const Route = createLazyFileRoute('/parlament/proiecte/$billId')({
  component: ParliamentBillRouteLayoutPage,
  // The server's 404 for a bill the API does not have: the page's own not-found view.
  notFoundComponent: BillNotFoundPage,
})

function ParliamentBillRouteLayoutPage() {
  const { billId } = Route.useParams()
  return <BillRouteLayout billId={billId} />
}
