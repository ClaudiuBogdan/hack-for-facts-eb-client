import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import {
  EMPTY_ADVANCED_MAP_ANALYTICS_TABLE_ROWS_RESULT,
  buildAdvancedMapAnalyticsTableRows,
  getAdvancedMapAnalyticsTableRowId,
  getDefaultAdvancedMapAnalyticsTableRowMode,
  resolveAdvancedMapAnalyticsTableRowMode,
  type AdvancedMapAnalyticsTableRowsResult,
  type AdvancedMapAnalyticsTableUatMetadata,
} from '@/components/maps/advanced-map-analytics/advanced-map-analytics-table-rows'
import type {
  AdvancedMapAnalyticsTableRow,
  AdvancedMapAnalyticsTableRowMode,
} from '@/components/maps/advanced-map-analytics/advanced-map-analytics-table-types'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { normalizeFilterSearchText } from '@/lib/filter-option-search'
import { NO_DATA_GROUP_ID } from '@/lib/map-bins/bins'
import { compareMapDecimals, readMapDecimal } from '@/lib/map-series/decimal'
import { buildGroupingValuesBySiruta, projectGroupedValuesToSiruta } from '@/lib/map-series/grouping'
import type { MapSeriesVectorCache } from '@/lib/map-series/interfaces'
import { cn, formatNumber } from '@/lib/utils'
import {
  buildGroupHover,
  buildRenderKeys,
  buildUatHover,
  noDataTextOf,
  readUatValue,
  refusedSeriesHover,
  type MapViewerHover,
  type MapViewerTarget,
} from '../map/map-viewer-layers'
import { isActiveSeriesRefused, modelColouringGroupWorkspace, type MapViewerGroupAggregate, type MapViewerModel, type MapViewerTableData } from '../model/map-viewer-model'
import { mapViewerUatNamesQueryOptions, uatNamesFromEntries, uatNamesFromShapes } from '../model/map-viewer-uat-names'

/**
 * The viewer's table: the accessible path to the numbers. Its rows are the editor's (`buildAdvancedMapAnalyticsTableRows`)
 * built from the values before the map's value filters, so a UAT or group the filters remove stays listed with its
 * value and the filters' marker, as in the details. Cells say what the hover and the details say.
 */


export interface MapViewerTableProps {
  /** The table's rows are built from `model.tableData`. */
  readonly model: MapViewerModel
  readonly mode: 'page' | 'embed' | 'card'
  /** The embed's height; with `mode`, decides whether the search is shown. */
  readonly height: number
  readonly selected: MapViewerTarget | null
  /** A row was chosen: the same target a click on the map gives. */
  readonly onSelect: (target: MapViewerTarget) => void
  readonly className?: string
}

/** Rows rendered before "Show all": a group set of hundreds of members, or every UAT, must not freeze the page. */
const MAP_VIEWER_TABLE_ROW_CAP = 200
const SEARCH_MIN_HEIGHT = 480
const NAME_COLUMN = 'name'
const NAME_COLLATOR = new Intl.Collator('ro', { sensitivity: 'base' })

type Row = AdvancedMapAnalyticsTableRow

/** The enabled series' values before value filters: with no filters, exactly the editor's `valuesBySeriesId`. */
function valuesBeforeFilters(data: MapViewerTableData): MapSeriesVectorCache {
  return new Map([...data.valuesBySeriesId].map(([id, filtered]) => [id, data.unfilteredValuesBySeriesId.get(id) ?? filtered]))
}

/**
 * The editor's table rows for the viewer's state, made the way the editor makes them, from the values before value
 * filters. Group rows and their totals are the editor's; UAT rows carry each UAT's own values, never its group's.
 */
// eslint-disable-next-line react-refresh/only-export-components -- the rows' builder lives with the table it feeds.
export function buildMapViewerTableRows({
  model,
  rowMode,
  uatMetadataBySirutaCode,
  unknownCountyLabel,
}: {
  readonly model: MapViewerModel
  readonly rowMode: AdvancedMapAnalyticsTableRowMode
  readonly uatMetadataBySirutaCode: Map<string, AdvancedMapAnalyticsTableUatMetadata>
  readonly unknownCountyLabel: string
}): AdvancedMapAnalyticsTableRowsResult {
  const data = model.tableData
  const valuesBySeriesId = valuesBeforeFilters(data)
  return buildAdvancedMapAnalyticsTableRows({
    rowMode,
    activeGroupWorkspace: model.activeGroupWorkspace,
    seriesColumns: model.series.map(({ id, label, unit }) => ({ id, label, unit })),
    enabledSeries: model.series.map((series) => series.definition),
    valuesBySeriesId,
    mapValuesBySeriesId: projectGroupedValuesToSiruta({ valuesBySeriesId, domainsBySeriesId: data.domainsBySeriesId, groupWorkspaces: model.mapState.groupWorkspaces }),
    domainsBySeriesId: data.domainsBySeriesId,
    groupValuesBySirutaCode: buildGroupingValuesBySiruta({ groupWorkspaces: model.mapState.groupWorkspaces }),
    uatMetadataBySirutaCode,
    activeSeriesId: model.activeSeriesId,
    showMemberValues: true,
    unknownCountyLabel,
    groupValuesBySeriesId: data.groupValuesBySeriesId,
  })
}

interface Column {
  readonly id: string
  readonly label: string
  readonly unit: string | undefined
  readonly active: boolean
  /** The series a UAT's own value is read from: a grouped series' source; none for a series computed per group. */
  readonly ownSeriesId: string | undefined
}

interface SortState {
  readonly columnId: string
  readonly desc: boolean
}

interface Block {
  readonly parent: Row
  readonly children: readonly Row[]
}

/** A group row followed by its members, or a UAT row alone. */
function toBlocks(rows: readonly Row[]): Block[] {
  const blocks: { parent: Row; children: Row[] }[] = []
  for (const row of rows) {
    const last = blocks[blocks.length - 1]
    if (row.kind === 'group-member' && last && last.parent.rowId === row.parentRowId) last.children.push(row)
    else blocks.push({ parent: row, children: [] })
  }
  return blocks
}

function targetOf(row: Row): MapViewerTarget {
  return row.kind === 'group' ? { kind: 'group', groupId: row.groupId ?? '' } : { kind: 'uat', siruta: row.sirutaCode ?? '' }
}

function isSameTarget(left: MapViewerTarget | null, right: MapViewerTarget): boolean {
  if (!left || left.kind !== right.kind) return false
  return left.kind === 'group' ? right.kind === 'group' && left.groupId === right.groupId : right.kind === 'uat' && left.siruta === right.siruta
}

interface ValueSources {
  /** Every series' values before value filters, the grouped series' sources included. */
  readonly unfiltered: MapSeriesVectorCache
  /** The values the map shows, after value filters: the enabled series only. */
  readonly filtered: MapSeriesVectorCache
}

/**
 * A UAT's own value for a column and whether the map's value filters remove it; null when it has none of its own: a
 * series computed per group (its value is its group's, never shown as a UAT's), or a grouped series whose source
 * values are not loaded. Under a grouped series a UAT reads its own value of the source, before filters, whether or
 * not the source is an enabled series; the editor's UAT rows read the group's value there instead.
 */
function uatValueOf(row: Row, column: Column, sources: ValueSources): { readonly value: string | undefined; readonly excluded: boolean } | null {
  const own = column.ownSeriesId
  if (!own) return null
  const siruta = row.sirutaCode ?? ''
  const before = sources.unfiltered.get(own) ?? sources.filtered.get(own)
  if (own !== column.id && !before) return null
  const value = own === column.id ? row.valuesBySeriesId[column.id] : before?.get(siruta)
  const filtered = sources.filtered.get(own)
  const excluded = filtered && before ? readUatValue({ siruta, valuesBySiruta: filtered, unfilteredValuesBySiruta: before }).excluded : false
  return { value, excluded }
}

/**
 * A group's cell, in the hover's words. A group without a value says why when the server gave a reason, instead of
 * "no data"; the reason's text is the one the hover adds as a note.
 */
function groupCellOf({ name, aggregate, unit, noDataText }: { readonly name: string; readonly aggregate: MapViewerGroupAggregate; readonly unit: string | undefined; readonly noDataText: string }): MapViewerHover {
  const hover = buildGroupHover({ name, aggregate, unit, noDataText })
  if (!hover.missing || aggregate.status === 'not_additive' || !aggregate.unavailableReason) return hover
  const withoutReason = buildGroupHover({ name, aggregate: { ...aggregate, unavailableReason: undefined }, unit, noDataText })
  const reason = hover.notes.find((note) => !withoutReason.notes.includes(note))
  return reason ? { ...hover, value: reason, notes: withoutReason.notes } : hover
}

function sortValueOf(row: Row, column: Column, sources: ValueSources): string | undefined {
  return row.kind === 'group' ? row.valuesBySeriesId[column.id] : uatValueOf(row, column, sources)?.value
}

type Classification = MapViewerModel['bins']['binsClassification']

function classOfKey(key: string | undefined, classification: Classification): string {
  return (key === undefined ? undefined : classification.groupsBySiruta.get(key)?.groupId) ?? NO_DATA_GROUP_ID
}

/**
 * Whether the colour filter keeps a row. When groups are coloured, a group, its members and a grouped UAT take the
 * group's class. When UATs are (a series of no set, under a set), every UAT row and member row takes its own; a group
 * row has none (`undefined`: its block keeps the members that match), and a group listed alone is kept when one of its
 * members is.
 */
function rowInClasses(
  row: Row,
  {
    selected,
    coloursGroups,
    groupsAlone,
    renderKeys,
    classification,
  }: {
    readonly selected: readonly string[]
    readonly coloursGroups: boolean
    readonly groupsAlone: boolean
    readonly renderKeys: ReadonlyMap<string, string>
    readonly classification: Classification
  },
): boolean | undefined {
  if (selected.length === 0) return true
  if (coloursGroups) {
    const key = row.kind === 'uat' ? renderKeys.get(row.sirutaCode ?? '') : row.groupId
    return selected.includes(classOfKey(key, classification))
  }
  if (row.kind !== 'group') return selected.includes(classOfKey(row.sirutaCode, classification))
  if (groupsAlone) return (row.memberSirutaCodes ?? []).some((code) => selected.includes(classOfKey(code, classification)))
  return undefined
}

function byName(left: Row, right: Row): number {
  return NAME_COLLATOR.compare(left.uatName, right.uatName) || getAdvancedMapAnalyticsTableRowId(left).localeCompare(getAdvancedMapAnalyticsTableRowId(right))
}

/**
 * Search, class filter and sort, by block: a group keeps its members under it, and is shown with all of them when
 * its own name matches, or with the matching ones. Sorted by a value, a row without one goes last either way.
 */
function arrangeRows({
  rows,
  matches,
  inClasses,
  sortValueOf: valueOf,
  desc,
}: {
  readonly rows: readonly Row[]
  readonly matches: (row: Row) => boolean
  /** `undefined` for a row with no class of its own (a group whose members are coloured): its matching members decide. */
  readonly inClasses: (row: Row) => boolean | undefined
  /** Absent when sorting by name. */
  readonly sortValueOf: ((row: Row) => string | undefined) | undefined
  readonly desc: boolean
}): Row[] {
  const blocks = toBlocks(rows).flatMap((block): Block[] => {
    const parentIn = inClasses(block.parent)
    if (parentIn === false) return []
    const children = parentIn === undefined ? block.children.filter((child) => inClasses(child) === true) : block.children
    if (parentIn === undefined && children.length === 0) return []
    if (matches(block.parent)) return [{ parent: block.parent, children }]
    const hits = children.filter(matches)
    return hits.length > 0 ? [{ parent: block.parent, children: hits }] : []
  })
  const keyed = blocks.map((block) => ({ block, value: valueOf ? readMapDecimal(valueOf(block.parent)) : undefined }))
  keyed.sort((left, right) => {
    const names = byName(left.block.parent, right.block.parent)
    if (!valueOf) return desc ? -names : names
    if (left.value === undefined || right.value === undefined) {
      if (left.value === right.value) return names
      return left.value === undefined ? 1 : -1
    }
    const order = compareMapDecimals(left.value, right.value)
    if (order === 0) return names
    return desc ? -order : order
  })
  return keyed.flatMap(({ block }) => [block.parent, ...block.children])
}

/**
 * The rows' names: the server's own read when the page carries it (the rows it rendered, spec §12), else the shapes the
 * map loads. Names are part of the rows: without them every UAT would read "UAT 155243".
 */
// eslint-disable-next-line react-refresh/only-export-components -- the table's names hook, shared with the Analysis view.
export function useMapViewerUatNames(mapViewType: MapViewerModel['mapViewType'], enabled = true) {
  // Never fetched here: only the route's server path reads it.
  const { data: entries } = useQuery({ ...mapViewerUatNamesQueryOptions(mapViewType), enabled: false })
  const { data, error, isFetching, refetch } = useGeoJsonData(mapViewType, { enabled: enabled && !entries?.length })
  const metadata = useMemo(() => (entries?.length ? uatNamesFromEntries(entries) : uatNamesFromShapes(data, mapViewType)), [data, entries, mapViewType])
  const ready = metadata.size > 0
  const failed = !ready && !isFetching && (Boolean(error) || data !== undefined)
  return { ready, failed, metadata, retry: () => void refetch() }
}

function ValueCell({ part }: Readonly<{ part: MapViewerHover | null }>) {
  // A series computed per group has no value of a UAT's own.
  if (!part) return <span aria-hidden="true" className="text-muted-foreground">–</span>
  return (
    // The value, a number and its unit, stays on one line and sizes the column; a note adds no width of its own
    // (inline-size containment) and wraps at its spaces into that width.
    <div className="flex flex-col items-end">
      <span className={cn('tabular-nums whitespace-nowrap', part.missing ? 'text-muted-foreground' : 'font-medium')}>{part.value}</span>
      {part.notes.map((note) => (
        <span key={note} className="self-stretch text-xs text-muted-foreground [contain:inline-size]">
          {note}
        </span>
      ))}
    </div>
  )
}

function SortIcon({ direction }: Readonly<{ direction: 'ascending' | 'descending' | 'none' }>) {
  if (direction === 'ascending') return <ArrowUp className="size-3.5 shrink-0" aria-hidden="true" />
  if (direction === 'descending') return <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
  return <ArrowUpDown className="size-3.5 shrink-0 opacity-50" aria-hidden="true" />
}

function TableSkeleton() {
  return (
    <div role="status" aria-label={t`Loading…`} className="space-y-2">
      <Skeleton className="h-9 w-full max-w-xs" />
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  )
}

const SEGMENT =
  'h-9 rounded-none border-foreground/25 bg-background px-2.5 text-sm font-normal text-muted-foreground shadow-none hover:bg-background hover:text-foreground data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground data-[state=on]:hover:text-background'
// Only the name stays in view; every series column scrolls under it, inside the table's own box. The name column has
// a fixed width: a name too long for it breaks rather than widening it. The left border is the selected row's mark,
// transparent otherwise so nothing moves.
const STICKY_NAME =
  'sticky left-0 z-10 w-36 min-w-36 max-w-36 border-r border-l-2 border-l-transparent text-left align-top [overflow-wrap:anywhere] sm:w-56 sm:min-w-56 sm:max-w-56'
// The pinned name is opaque, so the columns scrolling under it do not show through: a selected row's tint is
// layered over the background.
const SELECTED_STICKY = 'bg-background bg-linear-to-r from-foreground/10 to-foreground/10'

interface MapViewerTableRowProps {
  readonly row: Row
  readonly columns: readonly Column[]
  readonly isSelected: boolean
  readonly showCounty: boolean
  readonly cellOf: (row: Row, column: Column) => MapViewerHover | null
  readonly onSelect: (target: MapViewerTarget) => void
}

/** One row; memoised, so a new selection re-renders the two rows it moves between and not the others. */
const MapViewerTableRow = memo(function MapViewerTableRow({ row, columns, isSelected, showCounty, cellOf, onSelect }: MapViewerTableRowProps) {
  const target = targetOf(row)
  const isGroup = row.kind === 'group'
  let rowBackground = 'bg-background'
  let stickyBackground = 'bg-background'
  if (isSelected) {
    rowBackground = 'bg-foreground/10'
    stickyBackground = SELECTED_STICKY
  } else if (isGroup) {
    rowBackground = 'bg-muted'
    stickyBackground = 'bg-muted'
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect(target)
  }
  return (
    <TableRow
      tabIndex={0}
      aria-current={isSelected ? 'true' : undefined}
      onClick={() => onSelect(target)}
      onKeyDown={onKeyDown}
      className={cn('cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', rowBackground)}
    >
      <th
        scope="row"
        className={cn(STICKY_NAME, stickyBackground, 'border-b px-2 py-2 font-normal', isGroup && 'font-semibold', row.kind === 'group-member' && 'pl-6', isSelected && 'border-l-foreground')}
      >
        <span className="block [overflow-wrap:anywhere]">{row.uatName}</span>
        {row.kind === 'uat' && showCounty && row.countyName ? <span className="block text-xs text-muted-foreground">{row.countyName}</span> : null}
      </th>
      {columns.map((column) => (
        <TableCell key={column.id} className="border-b px-2 py-2 text-right align-top">
          <ValueCell part={cellOf(row, column)} />
        </TableCell>
      ))}
    </TableRow>
  )
})

export function MapViewerTable({ model, mode, height, selected, onSelect, className }: Readonly<MapViewerTableProps>) {
  const [preferredRowMode, setPreferredRowMode] = useState<AdvancedMapAnalyticsTableRowMode | null>(null)
  const [sort, setSort] = useState<SortState | null>(null)
  const [search, setSearch] = useState('')
  const [classes, setClasses] = useState<readonly string[]>([])
  // Rows shown past the first 200, for the view they were asked for: a new sort, search, filter or row view starts again.
  const [more, setMore] = useState<{ readonly viewKey: string; readonly count: number }>({ viewKey: '', count: 0 })
  // The rows get one function for good, so a parent that passes a new onSelect each render does not re-render them all.
  const onSelectRef = useRef(onSelect)
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])
  const select = useCallback((target: MapViewerTarget) => onSelectRef.current(target), [])
  const names = useMapViewerUatNames(model.mapViewType)
  // The table can still identify rows by code. Analysis needs the actual set of places.
  const ready = model.status === 'ready' && (names.ready || names.failed)
  const workspace = model.activeGroupWorkspace
  const hasGroups = (workspace?.groups.length ?? 0) > 0
  const rowMode = resolveAdvancedMapAnalyticsTableRowMode({
    preferredRowMode: preferredRowMode ?? getDefaultAdvancedMapAnalyticsTableRowMode({ activeGroupWorkspace: workspace }),
    activeGroupWorkspace: workspace,
  })
  const unknownCountyLabel = t`Unknown county`

  const data = model.tableData
  const result = useMemo(
    () => (ready ? buildMapViewerTableRows({ model, rowMode, uatMetadataBySirutaCode: names.metadata, unknownCountyLabel }) : EMPTY_ADVANCED_MAP_ANALYTICS_TABLE_ROWS_RESULT),
    [model, names.metadata, ready, rowMode, unknownCountyLabel],
  )

  const columns = useMemo<Column[]>(() => {
    const toColumn = (series: MapViewerModel['series'][number]): Column => {
      const domain = data.domainsBySeriesId.get(series.id)?.type
      let ownSeriesId: string | undefined
      if (series.definition.type === 'map-grouped-value-series') ownSeriesId = series.definition.sourceSeriesId
      else if (domain !== 'group') ownSeriesId = series.id
      return { id: series.id, label: series.label, unit: series.unit, active: series.id === model.activeSeriesId, ownSeriesId }
    }
    const active = model.series.filter((series) => series.id === model.activeSeriesId)
    const others = model.series.filter((series) => series.id !== model.activeSeriesId)
    return [...active, ...others].map(toColumn)
  }, [data.domainsBySeriesId, model.activeSeriesId, model.series])

  const noDataText = noDataTextOf(model.bins)
  const refusedSeriesIds = model.refusedSeriesIds
  const sources = useMemo<ValueSources>(
    () => ({ unfiltered: data.unfilteredValuesBySeriesId, filtered: data.valuesBySeriesId }),
    [data.unfilteredValuesBySeriesId, data.valuesBySeriesId],
  )

  const searchTexts = useMemo(() => {
    const texts = new Map<string, string>()
    for (const row of result.rows) {
      // In the Groups view a group is found by its members' names too; with its UATs listed, they match themselves.
      const members = row.kind === 'group' && rowMode === 'group_rows' ? (row.memberSirutaCodes ?? []).map((code) => names.metadata.get(code)?.uatName ?? '') : []
      texts.set(getAdvancedMapAnalyticsTableRowId(row), normalizeFilterSearchText([row.uatName, ...members].join(' ')))
    }
    return texts
  }, [names.metadata, result.rows, rowMode])

  // What the map colours: the groups of the active series' set, or UATs (a series of no set keeps UAT colours).
  const colouring = modelColouringGroupWorkspace(model)
  const coloursGroups = (colouring?.groups.length ?? 0) > 0
  const renderKeys = useMemo(() => buildRenderKeys(colouring), [colouring])
  const { binsCanApply, binsClassification } = model.bins
  // A refused series has no classes to choose: its preset's „no data” would hold every place.
  const classFilter = ready && !isActiveSeriesRefused(model) && binsCanApply && binsClassification.palette.length > 0
  const selectedClasses = useMemo(
    () => (classFilter ? classes.filter((id) => binsClassification.palette.some((entry) => entry.groupId === id)) : []),
    [binsClassification.palette, classFilter, classes],
  )

  const columnIds = [NAME_COLUMN, ...columns.map((column) => column.id)]
  const defaultSort: SortState = model.activeSeriesId && columnIds.includes(model.activeSeriesId) ? { columnId: model.activeSeriesId, desc: true } : { columnId: NAME_COLUMN, desc: false }
  const activeSort = sort && columnIds.includes(sort.columnId) ? sort : defaultSort
  const sortColumn = columns.find((column) => column.id === activeSort.columnId)
  const sortDesc = activeSort.desc
  const query = normalizeFilterSearchText(search)

  const arranged = useMemo(
    () =>
      arrangeRows({
        rows: result.rows,
        matches: (row) => query.length === 0 || (searchTexts.get(getAdvancedMapAnalyticsTableRowId(row)) ?? '').includes(query),
        inClasses: (row) => rowInClasses(row, { selected: selectedClasses, coloursGroups, groupsAlone: rowMode === 'group_rows', renderKeys, classification: binsClassification }),
        sortValueOf: sortColumn ? (row) => sortValueOf(row, sortColumn, sources) : undefined,
        desc: sortDesc,
      }),
    [binsClassification, coloursGroups, query, renderKeys, result.rows, rowMode, searchTexts, selectedClasses, sortColumn, sortDesc, sources],
  )
  const viewKey = JSON.stringify([rowMode, activeSort.columnId, activeSort.desc, query, selectedClasses, model.activeSeriesId])
  const limit = MAP_VIEWER_TABLE_ROW_CAP + (more.viewKey === viewKey ? more.count : 0)
  const shown = arranged.slice(0, limit)
  const nextStep = Math.min(MAP_VIEWER_TABLE_ROW_CAP, arranged.length - shown.length)

  const groupAggregates = model.groupAggregates
  const tableAggregates = result.groupAggregatesByRowId
  /** What the hover and the details say: the active column's groups read the model's totals, with its filter mark. */
  const cellOf = useCallback(
    (row: Row, column: Column): MapViewerHover | null => {
      if (refusedSeriesIds?.has(column.id)) return refusedSeriesHover(row.uatName)
      if (row.kind !== 'group') {
        const own = uatValueOf(row, column, sources)
        return own ? buildUatHover({ name: row.uatName, value: own.value, unit: column.unit, noDataText, excluded: own.excluded }) : null
      }
      const value = row.valuesBySeriesId[column.id]
      const modelAggregate = column.active ? groupAggregates.get(row.groupId ?? '') : undefined
      const aggregate: MapViewerGroupAggregate = modelAggregate ??
        tableAggregates.get(getAdvancedMapAnalyticsTableRowId(row))?.[column.id] ?? { value, status: readMapDecimal(value) === undefined ? 'empty' : 'complete' }
      return groupCellOf({ name: row.uatName, aggregate: { ...aggregate, value }, unit: column.unit, noDataText })
    },
    [groupAggregates, noDataText, refusedSeriesIds, sources, tableAggregates],
  )

  if (model.status === 'unavailable' || model.status === 'error') return null

  const showSearch = mode === 'page' || height >= SEARCH_MIN_HEIGHT
  const isGrouped = rowMode !== 'uat_rows'
  let nameLabel = model.mapViewType === 'County' ? t`Name` : t`UAT`
  if (isGrouped) nameLabel = t`Group / UAT`

  const toggleSort = (columnId: string) => {
    const desc = activeSort.columnId === columnId ? !activeSort.desc : columnId !== NAME_COLUMN
    setSort({ columnId, desc })
  }
  const ariaSortOf = (columnId: string): 'ascending' | 'descending' | 'none' => {
    if (activeSort.columnId !== columnId) return 'none'
    return activeSort.desc ? 'descending' : 'ascending'
  }
  const hiddenUngroupedUatCount = result.hiddenUngroupedUatCount

  return (
    <div data-map-viewer-table="" className={cn('flex min-w-0 max-w-full flex-col gap-2', mode !== 'page' && 'h-full min-h-0', className)}>
      {!ready ? (
        <TableSkeleton />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {hasGroups ? (
              <ToggleGroup
                type="single"
                variant="outline"
                value={rowMode}
                onValueChange={(next) => next && setPreferredRowMode(next as AdvancedMapAnalyticsTableRowMode)}
                aria-label={t`Rows`}
                className="gap-0"
              >
                <ToggleGroupItem value="uat_rows" className={SEGMENT}>
                  {t`UATs`}
                </ToggleGroupItem>
                <ToggleGroupItem value="group_rows" className={cn(SEGMENT, '-ml-px')}>
                  {t`Groups`}
                </ToggleGroupItem>
                <ToggleGroupItem value="group_rows_with_members" className={cn(SEGMENT, '-ml-px')}>
                  {t`Groups with UATs`}
                </ToggleGroupItem>
              </ToggleGroup>
            ) : null}
            {showSearch ? (
              // 16 px on a phone: a smaller field makes iOS zoom the page when it takes the focus.
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label={isGrouped ? t`Search group or UAT` : t`Search`}
                placeholder={isGrouped ? t`Search group or UAT` : t`Search`}
                className="h-9 min-w-[12rem] flex-1 text-base sm:max-w-xs sm:text-sm"
              />
            ) : null}
          </div>
          {classFilter ? (
            <ToggleGroup
              type="multiple"
              value={[...selectedClasses]}
              onValueChange={setClasses}
              aria-label={t`Filter by colour class`}
              className="flex-wrap justify-start gap-1"
            >
              {binsClassification.palette.map((entry) => (
                <ToggleGroupItem
                  key={entry.groupId}
                  value={entry.groupId}
                  size="sm"
                  className="h-8 gap-1.5 rounded-sm border border-foreground/20 px-2 text-xs font-normal data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:text-foreground"
                >
                  <span className="size-3 shrink-0 rounded-sm border border-foreground/15" style={{ backgroundColor: entry.color }} aria-hidden="true" />
                  {entry.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ) : null}
          {isGrouped && hiddenUngroupedUatCount > 0 ? <p className="text-xs text-muted-foreground">{t`${hiddenUngroupedUatCount} ungrouped UATs hidden.`}</p> : null}
          <Table
            aria-label={model.title || t`Table`}
            className="w-max min-w-full border-separate border-spacing-0 text-sm"
            containerClassName={cn('overflow-auto overscroll-x-contain rounded-md border', mode === 'page' ? 'max-h-[70vh]' : 'min-h-0 flex-1')}
          >
            <TableHeader>
              <tr>
                <th scope="col" aria-sort={ariaSortOf(NAME_COLUMN)} className={cn(STICKY_NAME, 'top-0 z-30 border-b bg-background px-2 py-2 text-xs font-medium text-muted-foreground')}>
                  <button type="button" onClick={() => toggleSort(NAME_COLUMN)} className="inline-flex items-center gap-1 hover:text-foreground">
                    {nameLabel}
                    <SortIcon direction={ariaSortOf(NAME_COLUMN)} />
                  </button>
                </th>
                {columns.map((column) => (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={ariaSortOf(column.id)}
                    className={cn('sticky top-0 z-20 min-w-[7rem] border-b bg-background px-2 py-2 text-right align-top text-xs font-medium text-muted-foreground', column.active && 'text-foreground')}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(column.id)}
                      className="flex w-full items-center justify-end gap-1 text-right hover:text-foreground"
                    >
                      {/* The values size the column: the label adds no width of its own (inline-size containment) and
                          wraps at its spaces into what they leave, at most 9rem and two lines. */}
                      <span
                        title={column.label}
                        className={cn('line-clamp-2 max-w-[9rem] flex-1 whitespace-normal [contain:inline-size]', column.active && 'font-semibold')}
                      >
                        {column.label}
                      </span>
                      <SortIcon direction={ariaSortOf(column.id)} />
                    </button>
                  </th>
                ))}
              </tr>
            </TableHeader>
            <TableBody>
              {shown.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="h-20 text-center text-muted-foreground">
                    {result.rows.length > 0 ? t`No results` : isActiveSeriesRefused(model) ? t`Serie indisponibilă` : t`No rows available.`}
                  </TableCell>
                </TableRow>
              ) : (
                shown.map((row) => (
                  <MapViewerTableRow
                    key={getAdvancedMapAnalyticsTableRowId(row)}
                    row={row}
                    columns={columns}
                    isSelected={isSameTarget(selected, targetOf(row))}
                    showCounty={model.mapViewType === 'UAT'}
                    cellOf={cellOf}
                    onSelect={select}
                  />
                ))
              )}
            </TableBody>
          </Table>
          {nextStep > 0 ? (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setMore({ viewKey, count: limit - MAP_VIEWER_TABLE_ROW_CAP + nextStep })}>
              {t`Show ${formatNumber(nextStep)} more`}
            </Button>
          ) : null}
        </>
      )}
    </div>
  )
}
