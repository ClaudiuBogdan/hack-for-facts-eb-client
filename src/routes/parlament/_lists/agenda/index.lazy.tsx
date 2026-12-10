import { createLazyFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ParliamentListFrame, ParliamentListSourceLine } from '@/features/parliament/components/parliament-list-frame'
import { ParliamentAgendaPage } from '@/features/parliament/components/parliament-agenda-page'

export const Route = createLazyFileRoute('/parlament/_lists/agenda/')({
  component: AgendaRoute,
})

function AgendaRoute() {
  const search = Route.useSearch()
  return (
    <ParliamentListFrame section="agenda" source={<ParliamentListSourceLine>{t`Sursa: Camera Deputaților, cdep.ro`}</ParliamentListSourceLine>}>
      <ParliamentAgendaPage search={search} />
    </ParliamentListFrame>
  )
}
