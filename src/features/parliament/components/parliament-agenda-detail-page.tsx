import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Skeleton } from '@/components/ui/skeleton'
import { VOTE_DETAIL_SURFACE, voteDetailPageContainerClassName as CONTAINER } from '../lib/vote-detail-theme'
import { useParliamentAgenda } from '../hooks/use-parliament-data'
import {
  countAgendaItemFilters,
  matchesAgendaItemFilter,
  type AgendaItemFilter,
} from '../lib/agenda-format'
import { AgendaDossierHeader } from './agenda-dossier-header'
import { AgendaItemRow } from './agenda-item-row'
import { ParliamentRecordWayBack } from './parliament-way-back-line'
import { ParliamentNotFoundPage } from './parliament-not-found-page'
import { ParliamentLoadErrorPage } from './parliament-load-error-page'
import { ParliamentToTopButton } from './parliament-to-top-button'

export function AgendaNotFound() {
  return (
    <ParliamentNotFoundPage
      wayBack="agenda"
      breadcrumbLabel={t`Ordine de zi negăsită`}
      title={t`Nu am găsit această ordine de zi`}
      description={t`Adresa nu corespunde niciunei ordini de zi publicate.`}
      actions={[{ label: t`Înapoi la ordinile de zi`, to: '/parlament/agenda', variant: 'primary' }]}
    />
  )
}

/** Every state of the page on the record pages' surface, the screen's height at least: the footer never mid-screen. */
function AgendaFrame({ children }: { readonly children: ReactNode }) {
  return (
    <div className="min-h-screen min-w-0" style={{ backgroundColor: VOTE_DETAIL_SURFACE }}>
      {children}
    </div>
  )
}

/** One order of business, with its numbered points in the printed order. */
export function ParliamentAgendaDetailPage({
  agendaKey,
  filter = 'toate',
  onFilter,
}: {
  readonly agendaKey: string
  /** The points the address names, and the way to write a choice there: the address alone decides what is shown. */
  readonly filter?: AgendaItemFilter
  readonly onFilter?: (filter: AgendaItemFilter) => void
}) {
  const { data, isPending, isError, refetch } = useParliamentAgenda(agendaKey)

  // A failed background read keeps the agenda (or its known absence) on screen.
  if (isError && data === undefined) {
    return (
      <AgendaFrame>
        <ParliamentLoadErrorPage
          wayBack="agenda"
          title={t`Ordinea de zi nu a putut fi încărcată`}
          description={t`Serviciul de date nu a răspuns. Încearcă din nou în câteva momente.`}
          onRetry={() => void refetch()}
        />
      </AgendaFrame>
    )
  }
  if (isPending) {
    return (
      <AgendaFrame>
        <ParliamentRecordWayBack section="agenda" container={CONTAINER} />
        <div className={CONTAINER} aria-busy="true">
          <Skeleton className="mt-8 h-64 w-full rounded-none" />
        </div>
      </AgendaFrame>
    )
  }
  if (!data) {
    return (
      <AgendaFrame>
        <AgendaNotFound />
      </AgendaFrame>
    )
  }

  const { agenda, items } = data
  const counts = countAgendaItemFilters(items)
  const visible = items.filter((item) => matchesAgendaItemFilter(item, filter))

  return (
    <AgendaFrame>
      <ParliamentRecordWayBack section="agenda" container={CONTAINER} />
      <div className={`${CONTAINER} space-y-6 py-8`}>
        <AgendaDossierHeader
          agenda={agenda}
          counts={counts}
          filter={filter}
          onFilterChange={(next) => onFilter?.(next)}
        />

        <section aria-label={t`Puncte pe ordinea de zi`}>
          {items.length === 0 ? (
            <p className="text-base text-[#505a5f] dark:text-[var(--pnrr-muted)]">
              {t`Sursa nu a publicat puncte pentru această ordine de zi.`}
            </p>
          ) : (
            <ul className="border-t border-[#e5e5e5] dark:border-[var(--pnrr-border)]">
              {visible.map((item) => (
                <AgendaItemRow key={item.agendaItemKey} item={item} />
              ))}
            </ul>
          )}
        </section>
      </div>
      <ParliamentToTopButton />
    </AgendaFrame>
  )
}
