import { ChevronDown, Search } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { formatCount } from '@/features/maps-hub/utils/maps-format'
import type { GridFilters } from '../hooks/use-visible-rows'

/**
 * The values' bar: Tabel | Hartă, the search and the county (table only), the values that are not numbers, and
 * „Doar completate”. Keyboard order is the visual order at both widths: the switch is drawn twice, beside Tabel | Hartă
 * on a phone and last on wide screens, both bound to one state (no CSS `order`).
 */
export function SeriesValuesBar({
  view,
  filters,
  counties,
  filledCount,
  invalidCount,
  onView,
  onFilters,
  onJumpToInvalid,
}: Readonly<{
  view: 'table' | 'map'
  filters: GridFilters
  counties: readonly string[]
  filledCount: number
  invalidCount: number
  onView: (view: 'table' | 'map') => void
  onFilters: (patch: Partial<GridFilters>) => void
  onJumpToInvalid: () => void
}>) {
  const { locale } = useLingui().i18n
  const filled = formatCount({ value: filledCount, locale })
  const filledOnly = (className: string) => (
    <label className={cn('shrink-0 cursor-pointer items-center gap-2 text-sm', className)}>
      <Switch aria-label={t`Only filled`} checked={filters.filledOnly} onCheckedChange={(checked) => onFilters({ filledOnly: checked })} />
      <span>{t`Only filled`}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{filled}</span>
    </label>
  )
  const count = invalidCount
  return (
    <div className="border-b bg-background/95 backdrop-blur md:sticky md:top-14 md:z-20">
      <div className="grid gap-2 px-3 py-2 sm:px-4 md:flex md:h-[3.25rem] md:items-center md:gap-3 md:py-0">
        <div className="flex items-center justify-between gap-2 md:contents">
          <div role="group" aria-label={t`See the values as a table or on a map`} className="inline-flex shrink-0 rounded-lg bg-muted p-1 text-sm">
            {(['table', 'map'] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={view === key}
                onClick={() => onView(key)}
                className={cn(
                  'h-10 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-7',
                  view === key ? 'bg-background font-medium text-foreground ring-1 ring-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {key === 'table' ? t`Table` : t`Map`}
              </button>
            ))}
          </div>
          {filledOnly('flex h-11 md:hidden')}
        </div>
        {view === 'table' ? (
          <div className="flex items-center gap-2 md:min-w-0 md:flex-1">
            <div className="relative min-w-0 flex-1 md:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                aria-label={t`Search a UAT by name or SIRUTA code`}
                placeholder={t`Search UAT`}
                value={filters.query}
                onChange={(event) => onFilters({ query: event.currentTarget.value })}
                className="h-11 pl-9 text-base md:h-8 md:text-sm"
              />
            </div>
            {/* A native select (the phone's own picker), drawn like the page's other fields. */}
            <div className="relative shrink-0">
              <select
                aria-label={t`County`}
                value={filters.county}
                onChange={(event) => onFilters({ county: event.currentTarget.value })}
                className="h-11 w-40 appearance-none rounded-md border border-input bg-background pr-8 pl-3 text-base font-normal text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-8 md:w-44 md:text-sm dark:scheme-dark"
              >
                <option value="">{t`All counties`}</option>
                {counties.map((county) => (
                  <option key={county} value={county}>
                    {county}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            </div>
          </div>
        ) : (
          <div className="md:flex-1" />
        )}
        {count > 0 ? (
          <button
            type="button"
            onClick={onJumpToInvalid}
            className="inline-flex h-11 w-fit items-center gap-1.5 rounded px-1 text-sm text-status-blocked-fg underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:h-8"
          >
            <span aria-hidden="true" className="size-2 rounded-full bg-status-blocked-fg" />
            {plural(count, { one: '# value is not a number', other: '# values are not numbers' })} · {t`show me`}
          </button>
        ) : null}
        {filledOnly('hidden h-8 md:flex')}
      </div>
    </div>
  )
}
