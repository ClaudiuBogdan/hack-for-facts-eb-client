import { memo } from 'react'
import { t } from '@lingui/core/macro'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { cn } from '@/lib/utils'
import { entityNounOne, type EntityKind } from '../stats/format'
import type { PlaceName } from './report-layout'
import { MapLink } from './report-parts'

/** One place of a list: its name and county, its value, and one more figure beside it. */
export interface PlaceRow {
  readonly key: string
  readonly place: PlaceName
  readonly value: string
  /** The last figure („×215”, „de 4,2 ori peste tendință”); `extraNote` is said to a screen reader before it. */
  readonly extra?: string
  readonly extraNote?: string
  readonly side?: 'low' | 'high'
}

/**
 * A ranked list of places with a link to the map on every row. One grid for the whole list (the rows are subgrids), so
 * the columns line up whatever each row holds. From 42 rem a table row; below, two lines: the name and the value, then
 * the county and the extra figure.
 */
const PLACE_GRID = 'grid grid-cols-[minmax(0,1fr)_auto_2.25rem] gap-x-3 @2xl:grid-cols-[1.5rem_minmax(0,1.3fr)_minmax(0,1fr)_auto_auto_2rem] @2xl:gap-x-5'
const PLACE_LINE = 'col-span-full grid grid-cols-subgrid items-center'

/** One row; memoised, so pointing at a row redraws that row and the one it leaves, not the whole list. */
const PlaceTableRow = memo(function PlaceTableRow({
  row,
  index,
  active,
  onShow,
  onActive,
}: Readonly<{ row: PlaceRow; index: number; active: boolean; onShow?: (key: string) => void; onActive?: (key: string | undefined) => void }>) {
  const Icon = row.side === 'high' ? ArrowUp : row.side === 'low' ? ArrowDown : undefined
  return (
    <div
      role="row"
      className={cn(PLACE_LINE, 'border-t py-1.5 text-sm @2xl:py-1', active && 'bg-muted/60')}
      onMouseEnter={() => onActive?.(row.key)}
      onFocus={() => onActive?.(row.key)}
    >
      {/* Below 42 rem the rank is not drawn, but a screen reader keeps it, so each value stays under its own head. */}
      <span role="cell" className="sr-only text-xs text-muted-foreground tabular-nums @2xl:not-sr-only">
        {index + 1}
      </span>
      <span role="cell" className="col-start-1 row-start-1 min-w-0 truncate font-medium @2xl:col-start-auto @2xl:row-start-auto">
        {row.place.name}
      </span>
      <span role="cell" className="col-start-1 row-start-2 min-w-0 truncate text-xs text-muted-foreground @2xl:col-start-auto @2xl:row-start-auto @2xl:text-sm">
        {row.place.context}
      </span>
      <span role="cell" className="col-start-2 row-start-1 justify-self-end font-medium tabular-nums whitespace-nowrap @2xl:col-start-auto @2xl:row-start-auto">
        {row.value}
      </span>
      <span
        role="cell"
        // Below 42 rem it spans the name's column too, so a long figure never narrows the name above it.
        className="col-span-2 col-start-1 row-start-2 flex items-center justify-self-end gap-1 text-xs text-muted-foreground tabular-nums whitespace-nowrap @2xl:col-span-1 @2xl:col-start-auto @2xl:row-start-auto @2xl:text-sm @2xl:text-foreground"
      >
        {Icon ? <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" /> : null}
        {row.extraNote ? <span className="sr-only">{row.extraNote}</span> : null}
        {row.extra}
      </span>
      <span role="cell" className="col-start-3 row-span-2 row-start-1 @2xl:col-start-auto @2xl:row-span-1 @2xl:row-start-auto">
        {onShow ? <MapLink name={row.place.name} onClick={() => onShow(row.key)} className="@2xl:size-8" /> : null}
      </span>
    </div>
  )
})

export function PlaceTable({
  label,
  kind,
  valueHead,
  extraHead,
  rows,
  onShow,
  activeKey,
  onActive,
}: Readonly<{
  label: string
  kind: EntityKind
  valueHead: string
  extraHead?: string
  rows: readonly PlaceRow[]
  /** Absent: no row links to the map (the host cannot show these places). */
  onShow?: (key: string) => void
  activeKey?: string
  onActive?: (key: string | undefined) => void
}>) {
  return (
    <div
      role="table"
      aria-label={label}
      className={cn(PLACE_GRID, 'border-b')}
      onMouseLeave={() => onActive?.(undefined)}
      onBlur={(event) => {
        // The focus left the list (not just moved to another row): nothing is pointed at.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onActive?.(undefined)
      }}
    >
      {/* Below 42 rem the heads are not drawn (each row reads as two lines), but a screen reader still has them. */}
      <div role="row" className={cn(PLACE_LINE, 'sr-only py-1 text-xs text-muted-foreground @2xl:not-sr-only @2xl:py-1')}>
        <span role="columnheader">#</span>
        <span role="columnheader">{entityNounOne(kind)}</span>
        <span role="columnheader">{kind === 'uat' ? t`County` : ''}</span>
        <span role="columnheader" className="justify-self-end">
          {valueHead}
        </span>
        <span role="columnheader" className="justify-self-end">
          {extraHead}
        </span>
        <span role="columnheader" />
      </div>
      {rows.map((row, index) => (
        <PlaceTableRow key={row.key} row={row} index={index} active={activeKey === row.key} onShow={onShow} onActive={onActive} />
      ))}
    </div>
  )
}
