import { Outlet, useLocation } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useParliamentBillDetail } from '../hooks/use-parliament-data'
import { resolveBillDetailActiveTab } from '../lib/bill-detail-nav'
import { BillDetailSkeleton } from './bill-detail-skeleton'
import { BillProfileLayout } from './bill-profile-layout'
import { ParliamentLoadErrorPage } from './parliament-load-error-page'
import { ParliamentNotFoundPage } from './parliament-not-found-page'

type Props = {
  readonly billId: string
}

/** Shared shell for bill detail nested routes — renders child tab content via Outlet. */
export function BillRouteLayout({ billId }: Props) {
  const { pathname } = useLocation()
  const activeTab = resolveBillDetailActiveTab(pathname)
  const { data: bill, isPending, isError, refetch } = useParliamentBillDetail(billId)

  if (isPending) {
    return <BillDetailSkeleton billId={billId} activeTab={activeTab} />
  }

  // A FAILED READ is not a missing bill — say so, and keep a retry available.
  if (isError) {
    return (
      <ParliamentLoadErrorPage
        wayBack="proiecte"
        breadcrumbLabel={t`Proiect indisponibil`}
        title={t`Proiectul de lege nu a putut fi încărcat`}
        description={t`Serviciul de date nu a răspuns. Proiectul poate exista — reîncearcă în câteva momente.`}
        onRetry={() => void refetch()}
      />
    )
  }

  if (!bill) {
    return <BillNotFoundPage />
  }

  return (
    <BillProfileLayout bill={bill} activeTab={activeTab}>
      <Outlet />
    </BillProfileLayout>
  )
}

/** A bill the API does not have: the page's own view, and the route's not-found view (a real 404 on the server). */
export function BillNotFoundPage() {
  return (
    <ParliamentNotFoundPage
      wayBack="proiecte"
      breadcrumbLabel={t`Proiect negăsit`}
      title={t`Proiectul de lege nu a fost găsit`}
      description={t`Nu am găsit proiectul legislativ cerut. Verifică linkul sau revino la lista de proiecte.`}
      actions={[
        {
          label: t`Toate proiectele de lege`,
          to: '/parlament/proiecte',
          variant: 'primary',
        },
        {
          label: t`Prezentare Parlament`,
          to: '/parlament',
          variant: 'secondary',
        },
      ]}
    />
  )
}
