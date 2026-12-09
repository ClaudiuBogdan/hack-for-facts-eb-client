import { createLazyFileRoute, useNavigate } from '@tanstack/react-router'
import { ParliamentListFrame } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentAgendaPage } from '@/features/parliament/components/parliament-agenda-page'

export const Route = createLazyFileRoute('/parlament/_lists/agenda/')({
  component: AgendaRoute,
})

function AgendaRoute() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/parlament/agenda/' })

  return (
    <ParliamentListFrame section="agenda">
      <ParliamentAgendaPage
        search={search}
        onSearchChange={(next) => {
          void navigate({
            // Defaults leave no param behind, so the plain URL stays canonical.
            search: () => ({
              ...(next.pagina && next.pagina > 1 ? { pagina: next.pagina } : {}),
              ...(next.an ? { an: next.an } : {}),
              ...(next.q ? { q: next.q } : {}),
            }),
          })
        }}
      />
    </ParliamentListFrame>
  )
}
