import { createLazyFileRoute } from '@tanstack/react-router'
import { AgendaNotFound, ParliamentAgendaDetailPage } from '@/features/parliament/components/parliament-agenda-detail-page'
import { useRecordSearchUpdate } from '@/features/parliament/hooks/use-list-search-update'

export const Route = createLazyFileRoute('/parlament/agenda/$agendaKey')({
  component: AgendaDetailRoute,
  // The server's 404 for an agenda the API does not have.
  notFoundComponent: AgendaNotFound,
})

function AgendaDetailRoute() {
  const params = Route.useParams()
  const { puncte } = Route.useSearch()
  const update = useRecordSearchUpdate('/parlament/agenda/$agendaKey', params)
  return <ParliamentAgendaDetailPage agendaKey={params.agendaKey} filter={puncte} onFilter={(next) => update({ puncte: next === 'toate' ? undefined : next })} />
}
