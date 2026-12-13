import { plural, t } from '@lingui/core/macro'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Props = {
  readonly page: number
  readonly totalPages: number
  readonly total: number
  readonly onPageChange: (page: number) => void
  readonly className?: string
  /** Names the nav for screen readers; the bar serves more than one list. */
  readonly ariaLabel?: string
  /**
   * Whether the pager may read past the first page (owner, 1 December 2026):
   * `sign-in`/`renew` put the sign-in control in its place, `pending` holds
   * it on the first page.
   */
  readonly gate?: PagingGateState
}

type PageItem = { readonly type: 'page'; readonly page: number } | { readonly type: 'ellipsis' }

function buildPageItems(current: number, total: number): PageItem[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => ({
      type: 'page' as const,
      page: index + 1,
    }))
  }

  const items: PageItem[] = [{ type: 'page', page: 1 }]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)

  if (start > 2) items.push({ type: 'ellipsis' })
  for (let page = start; page <= end; page += 1) {
    items.push({ type: 'page', page })
  }
  if (end < total - 1) items.push({ type: 'ellipsis' })
  items.push({ type: 'page', page: total })

  return items
}

type NavProps = {
  readonly page: number
  readonly totalPages: number
  readonly onPageChange: (page: number) => void
  readonly ariaLabel?: string
  /** Until the visitor is known, nothing moves past the first page. */
  readonly estimated?: boolean
  readonly held?: boolean
}

/**
 * The numbered pager on its own, with no count and no box around it.
 *
 * Split out of `VotesListPagination` so the list surfaces can put it on the
 * right-hand side of `ParliamentListFooter`, where the count is already
 * rendered once for the whole list — the bar used to carry its own copy, which
 * is how "N rezultate" ended up printed twice on the proiecte tab.
 */
export function ParliamentListPaginationNav({
  page,
  totalPages,
  onPageChange,
  ariaLabel,
  held = false,
  estimated = false,
}: NavProps) {
  if (totalPages <= 1) return null

  const safePage = Math.min(Math.max(1, page), totalPages)
  const pageItems = estimated ? [] : buildPageItems(safePage, totalPages)

  return (
    <nav className="flex flex-wrap items-center gap-1" aria-label={ariaLabel ?? t`Paginare`}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 rounded-none border-parliament-border bg-parliament-card"
        onClick={() => onPageChange(1)}
        disabled={safePage <= 1}
        aria-label={t`Prima pagină`}
      >
        <ChevronsLeft className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 rounded-none border-parliament-border bg-parliament-card"
        onClick={() => onPageChange(safePage - 1)}
        disabled={safePage <= 1}
        aria-label={t`Pagina anterioară`}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      {pageItems.map((item, index) =>
        item.type === 'ellipsis' ? (
          <span
            key={`ellipsis-${index}`}
            className="px-1 text-sm text-parliament-muted"
          >
            …
          </span>
        ) : (
          <Button
            key={item.page}
            type="button"
            variant={item.page === safePage ? 'default' : 'outline'}
            className={cn(
              'h-9 min-w-9 rounded-none px-3 text-sm',
              item.page === safePage
                ? 'border-parliament-fg bg-parliament-fg text-parliament-card hover:bg-parliament-fg/90'
                : 'border-parliament-border bg-parliament-card',
            )}
            onClick={() => onPageChange(item.page)}
            disabled={held && item.page > 1}
            aria-current={item.page === safePage ? 'page' : undefined}
          >
            {item.page}
          </Button>
        ),
      )}

      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 rounded-none border-parliament-border bg-parliament-card"
        onClick={() => onPageChange(safePage + 1)}
        disabled={safePage >= totalPages || held}
        aria-label={t`Pagina următoare`}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
      {!estimated && <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-9 w-9 rounded-none border-parliament-border bg-parliament-card"
        onClick={() => onPageChange(totalPages)}
        disabled={safePage >= totalPages || held}
        aria-label={t`Ultima pagină`}
      >
        <ChevronsRight className="h-4 w-4" />
      </Button>}
    </nav>
  )
}

/**
 * Count and pager in one bordered bar — still used by the member initiative
 * tab, which is a panel inside a profile rather than one of the list surfaces.
 */
export function VotesListPagination({
  page,
  totalPages,
  total,
  onPageChange,
  className,
  ariaLabel,
  gate = 'open',
}: Props) {
  const safePage = Math.min(Math.max(1, page), totalPages)

  return (
    <div
      className={cn(
        'flex flex-col gap-4 border border-parliament-border bg-parliament-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p className="text-sm text-parliament-fg">
        {/* The count stays bold, so the plural names only the noun: „1 rezultat", „25 de rezultate". */}
        <span className="font-bold">{total}</span>{' '}
        {plural(total, { one: 'rezultat', few: 'rezultate', other: 'de rezultate' })}
        {totalPages > 1 ? (
          <span className="text-parliament-muted">
            {' '}
            ({t`pagina ${String(safePage)} din ${String(totalPages)}`})
          </span>
        ) : null}
      </p>

      {gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : (
        <ParliamentListPaginationNav
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
          ariaLabel={ariaLabel ?? t`Paginare voturi`}
          held={gate === 'pending'}
        />
      )}
    </div>
  )
}
