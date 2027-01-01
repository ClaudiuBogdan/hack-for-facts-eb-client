import { createLazyFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ParliamentCommitteeDetailPage } from '@/features/parliament/components/parliament-committee-detail-page'
import { useRecordSearchUpdate } from '@/features/parliament/hooks/use-list-search-update'
import { ParliamentNotFoundPage } from '@/features/parliament/components/parliament-not-found-page'

export const Route = createLazyFileRoute('/parlament/comisii/$committeeKey')({
  component: ParliamentCommitteeDetailRoutePage,
  // The server's 404 for a committee the API does not have.
  notFoundComponent: CommitteeNotFound,
})

function CommitteeNotFound() {
  return (
    <ParliamentNotFoundPage
      breadcrumbLabel={t`Comisie negăsită`}
      title={t`Comisia nu a fost găsită`}
      description={t`Adresa nu corespunde niciunei comisii publicate.`}
      actions={[{ label: t`Toate comisiile`, to: '/parlament/comisii', variant: 'primary' }]}
    />
  )
}

function ParliamentCommitteeDetailRoutePage() {
  const params = Route.useParams()
  const { committeeKey } = params
  const { q, stadiu } = Route.useSearch()
  const update = useRecordSearchUpdate('/parlament/comisii/$committeeKey', params)
  return <ParliamentCommitteeDetailPage key={committeeKey} committeeKey={committeeKey} bills={{ q, stadiu }} onBills={update} />
}
