import { createLazyFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ParliamentAgendaDetailPage } from '@/features/parliament/components/parliament-agenda-detail-page'
import { ParliamentNotFoundPage } from '@/features/parliament/components/parliament-not-found-page'

export const Route = createLazyFileRoute('/parlament/agenda/$agendaKey')({
  component: AgendaDetailRoute,
  // The server's 404 for an agenda the API does not have.
  notFoundComponent: AgendaNotFound,
})

function AgendaNotFound() {
  return (
    <ParliamentNotFoundPage
      breadcrumbLabel={t`Ordine de zi negăsită`}
      title="Nu am găsit această ordine de zi"
      description="Cheia nu corespunde niciunei ordini de zi publicate."
      actions={[{ label: 'Înapoi la ordinile de zi', to: '/parlament/agenda', variant: 'primary' }]}
    />
  )
}

function AgendaDetailRoute() {
  const { agendaKey } = Route.useParams()
  return <ParliamentAgendaDetailPage agendaKey={agendaKey} />
}
