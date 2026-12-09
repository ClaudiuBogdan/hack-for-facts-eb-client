import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useCachedHubCounts } from '../data/hub-counts'
import { useHeldDeleteKeys, type HeldKey } from '../held-delete/held-delete'
import { useMapsLangSearch } from '../navigation/maps-search'
import { formatCount } from '../utils/maps-format'

export type HubTabName = 'maps' | 'series'

export const HUB_WRAP = 'mx-auto w-full max-w-6xl px-4 sm:px-6'

/** A cached count less the rows held for deletion; nothing until the list has answered in this visit (decision 3). */
function shownCount(count: number | null, held: ReadonlySet<HeldKey>, kind: 'map' | 'series'): number | null {
  if (count === null) return null
  let hidden = 0
  for (const key of held) if (key.startsWith(`${kind}:`)) hidden += 1
  return Math.max(0, count - hidden)
}

/**
 * The hub's one-line head: its title *is* the switch (Hărți · Serii de date, with counts), then the tab's one primary
 * action — „Hartă nouă” or „Serie nouă”, a 44 px „+” on a phone.
 */
export function MapsHubHead({ tab }: Readonly<{ tab: HubTabName }>) {
  const lang = useMapsLangSearch()
  const counts = useCachedHubCounts()
  const held = useHeldDeleteKeys()
  const primary = tab === 'maps' ? t`New map` : t`New data series`
  return (
    <header className={cn(HUB_WRAP, 'pt-4 md:pt-6')}>
      <div className="flex items-end justify-between gap-3 border-b">
        <nav aria-label={t`Maps and data series`} className="-mb-px flex min-w-0 items-end gap-5 sm:gap-8">
          <HubTab active={tab === 'maps'} tab="maps" label={t`Maps`} count={shownCount(counts.maps, held, 'map')} />
          <HubTab active={tab === 'series'} tab="series" label={t`Data series`} count={shownCount(counts.series, held, 'series')} />
        </nav>
        <div className="pb-2">
          <Button asChild className="size-11 gap-1.5 px-0 sm:h-9 sm:w-auto sm:px-4">
            <Link to={tab === 'maps' ? '/maps/editor/new' : '/maps/datasets/new'} search={lang} aria-label={primary}>
              <Plus className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{primary}</span>
            </Link>
          </Button>
        </div>
      </div>
    </header>
  )
}

/** A tab of the head (decision 7): links, the active one inside the page's H1 with `aria-current="page"`. The H1 is a
 * real box, not `display: contents`, which drops the heading role in some browsers. */
function HubTab({ active, tab, label, count }: Readonly<{ active: boolean; tab: HubTabName; label: string; count: number | null }>) {
  const lang = useMapsLangSearch()
  const { locale } = useLingui().i18n
  const link = (
    <Link
      to={tab === 'maps' ? '/maps/editor' : '/maps/datasets'}
      search={lang}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'inline-flex min-h-11 items-end gap-1.5 rounded-t-sm border-b-2 pb-2 text-xl font-semibold tracking-tight whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:text-2xl',
        active ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground',
      )}
    >
      {label}
      {count !== null ? (
        <span
          className={cn(
            'inline-flex h-5 min-w-5 items-center justify-center self-center rounded-full px-1.5 text-xs font-medium tracking-normal tabular-nums transition-colors',
            active ? 'bg-foreground/10 text-foreground' : 'bg-muted text-muted-foreground',
          )}
        >
          {formatCount({ value: count, locale })}
        </span>
      ) : null}
    </Link>
  )
  return active ? <h1 className="flex">{link}</h1> : link
}
