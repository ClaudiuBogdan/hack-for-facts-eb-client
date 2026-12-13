import { createLazyFileRoute } from '@tanstack/react-router'
import { AgendaNotFound, ParliamentAgendaDetailPage } from '@/features/parliament/components/parliament-agenda-detail-page'

export const Route = createLazyFileRoute('/parlament/agenda/$agendaKey')({
  component: AgendaDetailRoute,
  // The server's 404 for an agenda the API does not have.
  notFoundComponent: AgendaNotFound,
})

function AgendaDetailRoute() {
  const { agendaKey } = Route.useParams()
  return <ParliamentAgendaDetailPage agendaKey={agendaKey} />
}
