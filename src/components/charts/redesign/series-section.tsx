import { useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDown, ArrowUp, Copy, CopyPlus, Eye, EyeOff, GripVertical, ListFilter, Settings, Tags } from 'lucide-react'
import { useHotkeys } from 'react-hotkeys-hook'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Chart, Series } from '@/schemas/charts'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useClipboard } from '@/lib/hooks/useClipboard'
import { cn } from '@/lib/utils'
import { SeriesFilterDisplay } from '../components/filters-details/SeriesFilterDisplay'
import type { useChartStore } from '../hooks/useChartStore'
import { AddButton, ColourSwatch, DeleteMenuItem, RowMenu, SectionHead, VisibilitySwitch } from './row-parts'
import { seriesKindLabel } from './series-kind'

type ChartStore = ReturnType<typeof useChartStore>

interface SeriesSectionProps {
  readonly store: ChartStore
  /** A narrow rail of one-line rows, or a full-width table with what each series shows. */
  readonly layout: 'rail' | 'table'
  /** Table only: each enabled series' filters are listed in its row. */
  readonly showFilters?: boolean
  readonly onToggleFilters?: () => void
  /** The clipboard hook's, mounted once by the page: duplicate inserts after the series, copy takes a calculation's operands along. */
  readonly onDuplicate: (seriesId: string) => void
  readonly onCopy: (seriesId: string) => void
  readonly className?: string
}

export function SeriesSection({ store, layout, showFilters = false, onToggleFilters, onDuplicate, onCopy, className }: SeriesSectionProps) {
  const { chart, addSeries, deleteSeries, setSeries } = store
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))

  // With a row in focus, the page's copy, cut and duplicate keys act on its series.
  useClipboard({
    onCopy: () => {
      if (selectedId) onCopy(selectedId)
    },
    onCut: () => {
      if (!selectedId) return
      onCopy(selectedId)
      deleteSeries(selectedId)
    },
  })
  useHotkeys('mod+d', (event) => {
    event.preventDefault()
    if (selectedId) onDuplicate(selectedId)
  })

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = chart.series.findIndex((series) => series.id === active.id)
    const to = chart.series.findIndex((series) => series.id === over.id)
    if (from >= 0 && to >= 0) setSeries(arrayMove(chart.series, from, to))
  }

  const enabled = chart.series.filter((series) => series.enabled).length

  return (
    <section className={className} aria-label={t`Serii`}>
      <SectionHead title={t`Serii`} count={chart.series.length}>
        {enabled < chart.series.length ? <span className="mr-1 text-xs text-muted-foreground">{t`${enabled} afișate`}</span> : null}
        {layout === 'table' && onToggleFilters && chart.series.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2 text-muted-foreground hover:text-foreground"
            aria-pressed={showFilters}
            onClick={onToggleFilters}
          >
            <ListFilter className="size-4" aria-hidden="true" />
            {showFilters ? t`Ascunde filtrele` : t`Arată filtrele`}
          </Button>
        ) : null}
        <AddButton label={t`Add Series`} onClick={addSeries} />
      </SectionHead>

      {chart.series.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          <Trans>No data series yet.</Trans>
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={chart.series.map((series) => series.id)} strategy={verticalListSortingStrategy}>
            <ul className={cn(layout === 'table' ? 'border-t' : '-mx-1.5 mt-0.5')}>
              {chart.series.map((series, index) => (
                <SeriesRow
                  key={series.id}
                  chart={chart}
                  series={series}
                  layout={layout}
                  showFilters={showFilters}
                  store={store}
                  isFirst={index === 0}
                  isLast={index === chart.series.length - 1}
                  isSelected={selectedId === series.id}
                  onSelect={() => setSelectedId(series.id)}
                  onDeselect={() => setSelectedId((current) => (current === series.id ? null : current))}
                  onDuplicate={() => onDuplicate(series.id)}
                  onCopy={() => onCopy(series.id)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
    </section>
  )
}

interface SeriesRowProps {
  readonly chart: Chart
  readonly series: Series
  readonly layout: 'rail' | 'table'
  readonly showFilters: boolean
  readonly store: ChartStore
  readonly isFirst: boolean
  readonly isLast: boolean
  readonly isSelected: boolean
  readonly onSelect: () => void
  readonly onDeselect: () => void
  readonly onDuplicate: () => void
  readonly onCopy: () => void
}

function SeriesRow({ chart, series, layout, showFilters, store, isFirst, isLast, isSelected, onSelect, onDeselect, onDuplicate, onCopy }: SeriesRowProps) {
  const { updateSeries, deleteSeries, moveSeriesUp, moveSeriesDown, goToSeriesConfig } = store
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: series.id })
  const name = series.label
  const open = () => goToSeriesConfig(series.id)
  const setEnabled = (enabled: boolean) => updateSeries(series.id, (previous) => ({ ...previous, enabled }))

  const handle = (
    <button
      type="button"
      {...attributes}
      {...listeners}
      aria-label={t`Mută seria ${name}`}
      title={t`Trage pentru a schimba ordinea`}
      className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/60 transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing motion-reduce:transition-none md:opacity-0 md:group-hover/row:opacity-100"
    >
      <GripVertical className="size-4" aria-hidden="true" />
    </button>
  )
  const swatch = (
    <ColourSwatch
      value={series.config.color || chart.config.color}
      label={t`Culoarea seriei ${name}`}
      onCommit={(color) => updateSeries(series.id, { config: { ...series.config, color } })}
    />
  )
  const title = (
    <button
      type="button"
      onClick={open}
      title={name}
      className={cn(
        'min-w-0 truncate rounded-sm text-left text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
        !series.enabled && 'text-muted-foreground',
      )}
    >
      {name}
    </button>
  )
  const toggle = <VisibilitySwitch checked={series.enabled} onCheckedChange={setEnabled} label={t`Afișează seria ${name}`} />
  const menu = (
    <RowMenu label={t`Acțiuni pentru seria ${name}`}>
      <DropdownMenuItem onSelect={open}>
        <Settings className="mr-2 size-4" aria-hidden="true" />
        <Trans>Configure</Trans>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => updateSeries(series.id, { config: { ...series.config, showDataLabels: !series.config.showDataLabels } })}>
        <Tags className="mr-2 size-4" aria-hidden="true" />
        {series.config.showDataLabels ? t`Ascunde etichetele de date` : t`Arată etichetele de date`}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => moveSeriesUp(series.id)} disabled={isFirst}>
        <ArrowUp className="mr-2 size-4" aria-hidden="true" />
        <Trans>Move Up</Trans>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => moveSeriesDown(series.id)} disabled={isLast}>
        <ArrowDown className="mr-2 size-4" aria-hidden="true" />
        <Trans>Move Down</Trans>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={onDuplicate}>
        <CopyPlus className="mr-2 size-4" aria-hidden="true" />
        <Trans>Duplicate Series</Trans>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onCopy}>
        <Copy className="mr-2 size-4" aria-hidden="true" />
        <Trans>Copy Series</Trans>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => setEnabled(!series.enabled)}>
        {series.enabled ? <EyeOff className="mr-2 size-4" aria-hidden="true" /> : <Eye className="mr-2 size-4" aria-hidden="true" />}
        {series.enabled ? <Trans>Disable Series</Trans> : <Trans>Enable Series</Trans>}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DeleteMenuItem onDelete={() => deleteSeries(series.id)} />
    </RowMenu>
  )

  const style = { transform: CSS.Transform.toString(transform), transition }
  // A click anywhere on the row puts it in focus, without adding it to the tab order: its controls are the stops.
  const rowProps = { ref: setNodeRef, style, tabIndex: -1, onFocus: onSelect, onBlur: onDeselect, 'data-series-id': series.id }

  if (layout === 'rail') {
    return (
      <li
        {...rowProps}
        className={cn(
          'group/row relative flex items-center gap-2 rounded-md py-0.5 pl-0.5 pr-0.5 outline-hidden hover:bg-muted/70',
          isSelected && 'bg-muted/70',
          isDragging && 'z-10 bg-background shadow-md',
        )}
      >
        {handle}
        {swatch}
        <div className="flex min-w-0 flex-1 pl-0.5">{title}</div>
        {toggle}
        {menu}
      </li>
    )
  }

  // Table: the name with what the series is right after it, the row's controls at its end, and the filters, when
  // asked for, under the name.
  return (
    <li {...rowProps} className={cn('group/row relative border-b outline-hidden hover:bg-muted/40', isSelected && 'bg-muted/50', isDragging && 'z-10 bg-background shadow-md')}>
      <div className="flex min-h-10 items-center gap-2 py-1">
        {handle}
        {swatch}
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 pl-0.5">
          {title}
          <span className={cn('min-w-0 truncate text-xs text-muted-foreground', !series.enabled && 'opacity-70')}>{seriesKindLabel(series.type)}</span>
        </div>
        {toggle}
        {menu}
      </div>
      {showFilters && series.enabled ? (
        <div className="min-w-0 pb-3 pl-[3.875rem] pr-10 text-xs text-muted-foreground">
          <SeriesFilterDisplay series={series} chart={chart} />
        </div>
      ) : null}
    </li>
  )
}
