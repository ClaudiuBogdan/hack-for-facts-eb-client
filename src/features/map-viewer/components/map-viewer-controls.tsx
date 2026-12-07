import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Map as MapIcon, Table as TableIcon } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import type { MapViewerSeries } from '../model/map-viewer-model'

/**
 * The viewer's control row, in `/map`'s look: the Map | Table switch (with the page's own third view, Analysis, when
 * the page gives one) and the series picker, shown only when the map has several series and readers may switch.
 * The picker is `/map`'s `ChoiceSelect`: the phone's own picker on touch, safe inside a sheet.
 */

export type MapViewerView = 'map' | 'table'

export interface MapViewerViewOption<V extends string> {
  readonly value: V
  readonly label: string
  readonly icon?: ReactNode
}

export interface MapViewerControlsProps<V extends string = never> {
  readonly view: MapViewerView | V
  readonly onViewChange: (view: MapViewerView | V) => void
  /** Whether readers may switch to the table; without it (and no extra view) there is no switch. Default on. */
  readonly tableSwitch?: boolean
  /** A third view the page adds (the public page's Analysis). */
  readonly extraView?: MapViewerViewOption<V>
  readonly series: readonly MapViewerSeries[]
  readonly activeSeriesId: string | undefined
  readonly onSeriesChange: (seriesId: string) => void
  /** Whether readers may switch series. Default on. */
  readonly seriesSwitch?: boolean
  /**
   * `row`: one row, the picker then the switch at the end, the switch's words from `sm` (the page's head). `sheet`: a
   * column, the switch first and full width with its words beside the icons, then the picker (the phone's options sheet).
   */
  readonly layout?: 'row' | 'sheet'
  /** `compact`: 32 px tall, for a group floating on the map. */
  readonly size?: 'default' | 'compact'
  /**
   * The switch and the picker float on the map on their own, with no panel behind them: each on the page's ground with
   * a hairline border and a small shadow, so it reads over the map.
   */
  readonly floating?: boolean
  readonly className?: string
}

// `/map`'s segments: square, a quiet border, the chosen option filled in the text's colour.
const SEGMENT =
  'h-10 gap-1.5 rounded-none border-foreground/25 bg-background px-3 text-sm font-normal text-muted-foreground shadow-none hover:bg-background hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground data-[state=on]:hover:text-background'

/** A floating picker: the page's ground, a hairline border, a small shadow. */
const FLOATING_PICKER = 'border-border bg-background shadow-sm'

export function MapViewerControls<V extends string = never>({
  view,
  onViewChange,
  tableSwitch = true,
  extraView,
  series,
  activeSeriesId,
  onSeriesChange,
  seriesSwitch = true,
  layout = 'row',
  size = 'default',
  floating = false,
  className,
}: Readonly<MapViewerControlsProps<V>>) {
  const views: MapViewerViewOption<MapViewerView | V>[] = [
    { value: 'map', label: t`Map`, icon: <MapIcon className="size-4" aria-hidden="true" /> },
    ...(tableSwitch ? [{ value: 'table' as const, label: t`Table`, icon: <TableIcon className="size-4" aria-hidden="true" /> }] : []),
    ...(extraView ? [extraView] : []),
  ]
  const showViews = views.length > 1
  const showSeries = seriesSwitch && series.length > 1
  if (!showViews && !showSeries) return null
  const sheet = layout === 'sheet'
  const compact = size === 'compact'

  const picker = showSeries ? (
    <div className={sheet ? 'w-full' : cn('min-w-0 flex-1 sm:flex-none', compact ? 'sm:w-60' : 'sm:w-72')}>
      <ChoiceSelect
        value={activeSeriesId ?? ''}
        groups={[{ options: series.map((entry) => ({ value: entry.id, label: entry.label })) }]}
        onChange={onSeriesChange}
        label={t`Series`}
        triggerClassName={cn('h-10 w-full gap-2 rounded-none border-foreground/25 shadow-none', compact && 'h-8 px-2.5', floating && FLOATING_PICKER)}
      />
    </div>
  ) : null
  const switcher = showViews ? (
    <ToggleGroup
      type="single"
      variant="outline"
      value={view}
      onValueChange={(next) => next && onViewChange(next as MapViewerView | V)}
      aria-label={t`View`}
      className={sheet ? 'w-full gap-0' : cn('ml-auto gap-0', floating && 'shadow-sm')}
    >
      {views.map((option, index) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          aria-label={option.icon ? option.label : undefined}
          className={cn(SEGMENT, index > 0 && '-ml-px', sheet && 'flex-1', compact && 'h-8 px-2.5', floating && 'border-border')}
        >
          {option.icon}
          {/* With an icon, in a row the word from `sm`: on a phone the icon carries it, named for assistive tech. A sheet has the room. */}
          <span className={option.icon && !sheet ? 'hidden sm:inline' : undefined}>{option.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  ) : null

  if (sheet) {
    return (
      <div className={cn('flex flex-col gap-3', className)}>
        {switcher}
        {picker}
      </div>
    )
  }
  return (
    <div className={cn('flex flex-wrap items-center gap-2 sm:gap-3', className)}>
      {picker}
      {switcher}
    </div>
  )
}
