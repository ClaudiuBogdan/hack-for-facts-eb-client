import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, RefreshCcw, Search } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { MAPS_LIST_PAGE } from '../navigation/maps-search'
import { formatCount } from '../utils/maps-format'
import { usePatchHubSearch, type ListSort } from '../hooks/use-list-controls'

/**
 * The hub's table pieces, shared by its two tabs: a compact table whose rows are links (the title's `::after` covers
 * the row, the actions sit above it), the filter past eight rows, „show more” in steps of twenty, and the empty and
 * failed states.
 */

/** The title is the row's link; its ::after covers the row, the action buttons sit above it. No button inside a link. */
export const ROW_LINK =
  'line-clamp-2 text-sm font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset md:line-clamp-1 md:block md:truncate'

/** The filter field: only past eight rows (the owner's list rule), and the same height before and after it appears. */
export function ListSearch({ label, query }: Readonly<{ label: string; query: string }>) {
  const patch = usePatchHubSearch()
  return (
    <div className="relative w-full sm:w-72">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search"
        aria-label={label}
        placeholder={t`Search by name`}
        value={query}
        onChange={(event) => patch({ q: event.currentTarget.value || undefined, n: undefined })}
        className="h-11 pl-9 text-base sm:h-9 sm:text-sm"
      />
    </div>
  )
}

export function SortHeader({ label, active, sort, onSort }: Readonly<{ label: string; active: boolean; sort: ListSort; onSort: () => void }>) {
  const Arrow = sort === 'name' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      onClick={onSort}
      className={cn(
        'inline-flex items-center gap-1 rounded text-left hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        active && 'text-foreground',
      )}
    >
      {label}
      {active ? (
        <>
          <Arrow className="size-3" aria-hidden="true" />
          <span className="sr-only">{t`(sorted)`}</span>
        </>
      ) : null}
    </button>
  )
}

export function TableFrame({ columns, head, children, footer }: Readonly<{ columns: string; head: ReactNode; children: ReactNode; footer?: ReactNode }>) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className={cn('hidden h-9 items-center gap-x-3 border-b pr-2 pl-3 text-xs text-muted-foreground md:grid', columns)}>{head}</div>
      <ul className="divide-y">{children}</ul>
      {footer}
    </div>
  )
}

export function Row({ columns, children }: Readonly<{ columns: string; children: ReactNode }>) {
  return (
    <li
      className={cn(
        'group relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-2 pr-1 pl-3 transition-colors hover:bg-muted/50 md:h-12 md:gap-x-3 md:py-0 md:pr-2',
        columns,
      )}
    >
      {children}
    </li>
  )
}

export function Cell({ children, className }: Readonly<{ children: ReactNode; className?: string }>) {
  return <div className={cn('hidden min-w-0 truncate text-sm md:block', className)}>{children}</div>
}

/** The row's facts on a phone. Each fact carries its separator in the gutter to its left; the row is shifted left by
 * that gutter and clipped, so a fact that starts a line (the first, or one that wrapped) shows no stray dot. */
export function PhoneMeta({ items }: Readonly<{ items: readonly ReactNode[] }>) {
  return (
    <div className="mt-0.5 overflow-hidden md:hidden">
      <div className="-ml-3 flex flex-wrap items-center text-xs text-muted-foreground">
        {items.map((item, index) => (
          <span key={index} className="relative inline-flex items-center pl-3 whitespace-nowrap">
            <span aria-hidden="true" className="absolute left-1 text-muted-foreground/60">
              ·
            </span>
            {item}
          </span>
        ))}
      </div>
    </div>
  )
}

/** A row's buttons, above the title link's cover. */
export function Actions({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="relative z-10 flex items-center justify-end gap-0.5">{children}</div>
}

export function MoreFooter({ shown, total }: Readonly<{ shown: number; total: number }>) {
  const patch = usePatchHubSearch()
  const { locale } = useLingui().i18n
  if (total <= shown) return null
  const shownCount = formatCount({ value: shown, locale })
  const totalCount = formatCount({ value: total, locale })
  const more = Math.min(MAPS_LIST_PAGE, total - shown)
  return (
    <div className="flex items-center justify-between gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
      <span className="tabular-nums">{t`${shownCount} of ${totalCount}`}</span>
      <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={() => patch({ n: shown + MAPS_LIST_PAGE })}>
        {t`Show ${more} more`}
      </Button>
    </div>
  )
}

/** A list that could not be read: what failed, in words, and a retry. */
export function ListError({ title, onRetry }: Readonly<{ title: string; onRetry: () => void }>) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border px-4 py-10 text-center text-sm">
      <p className="font-medium">{title}</p>
      <p className="text-muted-foreground">{t`Try again; if it still doesn't work, come back a little later.`}</p>
      <Button variant="outline" className="h-11 gap-2 sm:h-9" onClick={onRetry}>
        <RefreshCcw className="size-4" aria-hidden="true" />
        {t`Try again`}
      </Button>
    </div>
  )
}

export function EmptyState({ title, lede, children }: Readonly<{ title: string; lede: string; children: ReactNode }>) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{lede}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">{children}</div>
    </div>
  )
}
