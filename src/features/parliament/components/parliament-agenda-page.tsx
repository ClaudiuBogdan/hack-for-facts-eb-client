import { t } from '@lingui/core/macro'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { useAgendaList } from '../hooks/use-agenda-list'
import type { ParliamentAgendaSearch } from '../lib/agenda-format'
import { AgendaLedger } from './agenda-list-ledger'
import { AgendaNewest } from './agenda-list-newest'
import { AgendaListToolbar } from './agenda-list-toolbar'

/**
 * The orders of business of the Chamber of Deputies (`/parlament/agenda`), design B (owner, 9 Dec 2026): the newest
 * agenda opened, then the archive as a ledger.
 *
 * An agenda records an INTENTION, not an outcome. On the first page with no filter the newest agenda stands opened
 * under the toolbar (its days, figures and first debate points, bills linked), and the ledger goes on from the agenda
 * before it. With a filter or on a later page the ledger alone: inside a filter the newest would read as "the current
 * sitting", which it is not.
 *
 * The address keeps today's keys (`pagina`, `an`, `q`). The fields replace the address; the pages and "Șterge
 * filtrele" are links (a Back step). Every change keeps `lang`, and nothing is written on load.
 */
export function ParliamentAgendaPage({ search }: { readonly search: ParliamentAgendaSearch }) {
  const read = useAgendaList(search)
  const newest = read.page === 1 && !read.hasFilters ? read.agendas[0] : undefined
  return (
    <div data-agenda-list>
      <AgendaListToolbar search={search} total={read.total} pending={!read.isFailed && !read.isRefused} />
      {newest ? (
        <div className="mt-6 border-t border-border/70 pt-6">
          <AgendaNewest agenda={newest} />
          <h2 className={cn(HUB_CAPTION_CLASS, 'mb-2 mt-10')}>{t`Ordinile de zi dinainte`}</h2>
        </div>
      ) : (
        <div className="mt-4" />
      )}
      <AgendaLedger read={read} skip={newest?.agendaKey} />
    </div>
  )
}
