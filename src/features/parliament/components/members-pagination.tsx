import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import { cn } from '@/lib/utils'
import { getPaginationRange } from '@/lib/pagination-range'
import {
  countedNoun,
  formatParliamentTotal,
  parliamentListStrongClassName,
} from '../lib/list-surface-theme'
import { parliamentPaginationButtonClassName } from '../lib/table-theme'
import { ParliamentListFooter } from './parliament-list-surface'

type Props = {
  readonly page: number
  readonly totalPages: number
  readonly total: number
  /**
   * Whether the pager may read past the first page: `sign-in`/`renew` put the
   * sign-in control in its place, `pending` holds it on the first page.
   */
  readonly gate?: PagingGateState
  readonly onPageChange: (page: number) => void
}

/** PNRR-style pagination for the members directory */
export function MembersPagination({
  page,
  totalPages,
  total,
  gate = 'open',
  onPageChange,
}: Props) {
  if (totalPages <= 1 && total === 0) {
    return null
  }

  const safePage = Math.min(Math.max(1, page), totalPages)
  // Until the visitor is known, nothing moves past the first page.
  const held = gate === 'pending'

  return (
    <ParliamentListFooter
      summary={
        <>
          <span className={parliamentListStrongClassName}>
            {formatParliamentTotal(total)}
          </span>{' '}
          {countedNoun(total, 'parlamentar', 'parlamentari')}
          {totalPages > 1 ? ` · pagina ${safePage} din ${totalPages}` : ''}
        </>
      }
      gate={gate}
    >
      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <div className="flex items-center gap-1 sm:hidden">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              className={cn(parliamentPaginationButtonClassName, 'h-8 w-8')}
              aria-label="Pagina anterioară"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs tabular-nums text-parliament-frame-muted">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages || held}
              onClick={() => onPageChange(safePage + 1)}
              className={cn(parliamentPaginationButtonClassName, 'h-8 w-8')}
              aria-label="Pagina următoare"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onPageChange(safePage - 1)}
              className={cn(parliamentPaginationButtonClassName, 'gap-1 px-3 text-xs font-bold')}
              aria-label="Pagina anterioară"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>

            <div className="flex items-center gap-1">
              {getPaginationRange(safePage, totalPages).map((item, index) =>
                item === 'ellipsis' ? (
                  <span
                    key={`ellipsis-${index}`}
                    className="shrink-0 px-1.5 text-xs text-parliament-frame-muted"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    disabled={held && item > 1}
                    onClick={() => onPageChange(item)}
                    className={cn(
                      'h-8 w-8 shrink-0 border-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus',
                      item === safePage
                        ? 'border-parliament-frame-fg bg-parliament-frame-fg text-parliament-page'
                        : 'border-parliament-border-strong bg-parliament-card text-parliament-frame-fg hover:bg-parliament-frame-fg hover:text-parliament-page',
                    )}
                    aria-current={item === safePage ? 'page' : undefined}
                  >
                    {item}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              disabled={safePage >= totalPages || held}
              onClick={() => onPageChange(safePage + 1)}
              className={cn(parliamentPaginationButtonClassName, 'gap-1 px-3 text-xs font-bold')}
              aria-label="Pagina următoare"
            >
              Următor
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </ParliamentListFooter>
  )
}
