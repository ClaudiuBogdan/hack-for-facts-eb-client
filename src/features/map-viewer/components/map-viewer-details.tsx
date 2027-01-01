import { lazy, Suspense, useMemo, useState } from 'react'
import type { FeatureCollection, Geometry } from 'geojson'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ExternalLink, X } from 'lucide-react'
import { formatAdvancedMapAnalyticsSeriesValue } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-formatting'
import { getEntityCuiFromUatProperties, resolveUatDisplayTitle } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-uat-properties'
import type { UatProperties } from '@/components/maps/interfaces'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { adaptMapBoundaryData } from '@/features/advanced-map-analytics/map-boundary-data'
import { entityYearSearch } from '@/features/entities/lib/entity-year-link'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { useMediaQuery } from '@/hooks/use-media-query'
import { readMapDecimal } from '@/lib/map-series/decimal'
import { cn } from '@/lib/utils'
import type { MapGroup } from '@/schemas/advanced-map-analytics'
import {
  buildGroupHover,
  buildUatHover,
  noDataColorOf,
  excludedByFiltersText,
  groupLabelOf,
  readUatValue,
  refusedSeriesHover,
  type MapViewerHover,
  type MapViewerTarget,
} from '../map/map-viewer-layers'
import { isActiveSeriesRefused, type MapViewerModel, type MapViewerNote } from '../model/map-viewer-model'
import { budgetPeriodText } from '../model/map-viewer-series-period'
import { notedSeriesIds } from '../model/map-viewer-source'
import { warningText } from '../model/map-viewer-warnings'
import { LEGEND_SWATCH, MapViewerNotesMarker } from './map-viewer-legend'
import { splitValueUnit } from './map-viewer-value-unit'

/**
 * The details of the selected UAT or group: its name (and county), its value, the group it belongs to or its members
 * with their values, the uploaded note, and the caveats behind one marker. Beside or over the map from 1024 px, a sheet from
 * the bottom below. Values and notes are the hover's: the same texts and the same rule that a group series' value is
 * never shown as a member's own.
 */

export interface MapViewerDetailsProps {
  readonly model: MapViewerModel
  readonly selected: MapViewerTarget | null
  readonly onClose: () => void
  /**
   * From 1024 px: `panel` is a column beside the map; `overlay` is a card floating over the map's right side, inside the
   * map's frame (which must be `relative`), so the map keeps its width and view. Below 1024 px both are the sheet.
   * `inline` is plain content at every width, for a container that is itself the panel (the settings panel's „Selection").
   */
  readonly placement?: 'panel' | 'overlay' | 'inline'
  readonly className?: string
}

const WIDE = '(min-width: 1024px)'
const PANEL = 'w-80 shrink-0 overflow-y-auto border-l bg-background p-4'
/**
 * Over the map's top right: at most 360 px wide, its own scroll, and clear of the frame's bottom, where MapLibre's
 * credits sit (right) and the legend card (left).
 */
const OVERLAY = 'absolute top-3 right-3 z-20 max-h-[calc(100%-4.5rem)] w-90 max-w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain rounded-md border bg-background p-4 shadow-lg'
/** Up to this many members, the list is shown whole; past it, a search box and a scrolled list. */
const MEMBERS_WITHOUT_SEARCH = 8

// The Markdown renderer (react-markdown, remark-gfm) loads only for a Markdown note.
const NoteMarkdown = lazy(() =>
  import('@/features/advanced-map-analytics/components/map-analytics-payload-markdown').then((module) => ({ default: module.MapAnalyticsPayloadMarkdown })),
)

interface MemberRow {
  readonly siruta: string
  readonly name: string
  /** Absent for a group series: its value is the group's, copied onto each member. */
  readonly value?: string
  readonly missing?: boolean
  /** The map's value filters remove it: its value is shown, but the map does not colour it. */
  readonly excluded?: boolean
}

interface DetailsContent {
  readonly title: string
  readonly entityCui?: string
  /** The period of the budget the map shows: the institution's page opens on the same year. */
  readonly budgetPeriod?: string
  readonly county?: string
  /** The selection's own value: absent for a UAT inside a group under a group series. */
  readonly own?: MapViewerHover
  /** For a UAT inside a group: the group, with its value and counts. */
  readonly group?: MapViewerHover
  readonly members: readonly MemberRow[]
  readonly note?: MapViewerNote
  readonly notes: readonly string[]
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('ro-RO')

function isSafeHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}

function hostOf(url: string): string {
  try {
    return new URL(url.trim()).host || url.trim()
  } catch {
    return url.trim()
  }
}

function Note({ note }: Readonly<{ note: MapViewerNote }>) {
  const box = 'rounded-md border bg-muted/30 px-3 py-2 text-sm leading-6 break-words'
  if (note.type === 'text') return <p className={cn(box, 'whitespace-pre-wrap')}>{note.value.text}</p>
  if (note.type === 'markdown') {
    return (
      <div className={box}>
        <Suspense fallback={<Skeleton className="h-12 w-full" />}>
          <NoteMarkdown markdown={note.value.markdown} />
        </Suspense>
      </div>
    )
  }
  const label = note.value.label?.trim() || hostOf(note.value.url)
  if (!isSafeHttpUrl(note.value.url)) return <p className={box}>{label}</p>
  return (
    <a href={note.value.url} target="_blank" rel="noopener noreferrer" className={cn(box, 'flex items-start justify-between gap-3 font-medium hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring')}>
      <span className="min-w-0">{label}</span>
      <ExternalLink className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </a>
  )
}

function ValueBlock({ part }: Readonly<{ part: MapViewerHover }>) {
  return (
    <div>
      <p className={cn('text-lg tabular-nums', part.missing ? 'text-muted-foreground' : 'font-semibold')}>{part.value}</p>
      {part.notes.map((note) => (
        <p key={note} className="text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </div>
  )
}

function MemberList({ members }: Readonly<{ members: readonly MemberRow[] }>) {
  const [query, setQuery] = useState('')
  const searchable = members.length > MEMBERS_WITHOUT_SEARCH
  const wanted = fold(query.trim())
  const shown = searchable && wanted ? members.filter((member) => fold(member.name).includes(wanted)) : members
  const list = (
    <ul aria-label={t`Members`} className="divide-y">
      {shown.map((member) => (
        <li key={member.siruta} className="py-1.5 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">{member.name}</span>
            {member.value !== undefined ? <span className={cn('shrink-0 tabular-nums', member.missing ? 'text-muted-foreground' : 'font-medium')}>{member.value}</span> : null}
          </div>
          {member.excluded ? <p className="text-xs text-muted-foreground">{excludedByFiltersText()}</p> : null}
        </li>
      ))}
    </ul>
  )
  return (
    <div className="space-y-2">
      <p className="flex items-baseline gap-2 text-xs font-medium text-muted-foreground">
        <span>{t`Members`}</span>
        <span className="tabular-nums">{members.length}</span>
      </p>
      {searchable ? (
        <>
          {/* 16 px on a phone: a smaller field makes iOS zoom the page when it takes the focus. */}
          <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t`Search members`} placeholder={t`Search members`} className="h-9 text-base sm:text-sm" />
          <div className="max-h-72 overflow-y-auto overscroll-contain pr-1">
            {list}
            {shown.length === 0 ? <p className="py-2 text-sm text-muted-foreground">{t`No results`}</p> : null}
          </div>
        </>
      ) : (
        list
      )}
    </div>
  )
}

/**
 * The settings panel's value (`inline`): the number large, its unit small after it; a missing value is a no-data swatch
 * and small words, never large. Other texts that stand for a value (cannot be added up) stay small and muted too.
 */
function LeadValueBlock({ part, unit, noDataColor }: Readonly<{ part: MapViewerHover; unit: string | undefined; noDataColor: string }>) {
  const { number, unit: unitText } = splitValueUnit(part.value, unit)
  return (
    <div>
      {part.missing ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className={cn('size-3', LEGEND_SWATCH)} style={{ background: noDataColor }} aria-hidden="true" />
          {part.value === t`no data` ? t`No data` : part.value}
        </p>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-2xl font-semibold tabular-nums">{number}</span>
          {unitText ? <span className="text-sm text-muted-foreground">{unitText}</span> : null}
        </p>
      )}
      {part.notes.map((note) => (
        <p key={note} className="text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </div>
  )
}

function DetailsBody({ content, groupKey, lead }: Readonly<{ content: DetailsContent; groupKey: string; lead?: { unit: string | undefined; noDataColor: string } }>) {
  const members = content.members.length > 0 ? <MemberList key={groupKey} members={content.members} /> : null
  return (
    <div className="space-y-4">
      {content.own ? lead ? <LeadValueBlock part={content.own} {...lead} /> : <ValueBlock part={content.own} /> : null}
      {content.note ? <Note note={content.note} /> : null}
      {content.group ? (
        <section aria-label={content.group.title} className="space-y-3 border-t pt-3">
          <div>
            <p className="text-sm font-medium">{content.group.title}</p>
            {/* In the panel the group's value leads when the UAT has none of its own (a group series). */}
            {lead && !content.own ? <LeadValueBlock part={content.group} {...lead} /> : <ValueBlock part={content.group} />}
          </div>
          {members}
        </section>
      ) : (
        members
      )}
      {content.notes.length > 0 ? <MapViewerNotesMarker notes={content.notes} className="-ml-1.5" /> : null}
    </div>
  )
}

function useDetailsContent(model: MapViewerModel, selected: MapViewerTarget | null): DetailsContent | null {
  const { data } = useGeoJsonData(model.mapViewType, { enabled: selected !== null })
  const propertiesBySiruta = useMemo(() => {
    const shapes = adaptMapBoundaryData(data, model.mapViewType)
    const features = shapes?.type === 'FeatureCollection' ? (shapes as FeatureCollection<Geometry | null, UatProperties | null>).features : []
    return new Map(features.map((feature) => [String(feature.properties?.natcode ?? '').trim(), feature.properties ?? undefined]))
  }, [data, model.mapViewType])

  if (!selected || model.status !== 'ready') return null
  const unit = model.series.find((series) => series.id === model.activeSeriesId)?.unit
  const noDataText = t`no data`
  const refused = isActiveSeriesRefused(model)
  const workspace = model.activeGroupWorkspace
  const nameOf = (siruta: string) => resolveUatDisplayTitle(propertiesBySiruta.get(siruta), siruta)
  const groupOf = (entry: MapGroup) => refused ? refusedSeriesHover(groupLabelOf(entry)) : buildGroupHover({ name: groupLabelOf(entry), aggregate: model.groupAggregates.get(entry.id), unit, noDataText })
  // A UAT's value before value filters, as the group counts read it; one the filters remove keeps it, marked.
  const uatValue = (siruta: string) => readUatValue({ siruta, valuesBySiruta: model.valuesBySiruta, unfilteredValuesBySiruta: model.unfilteredValuesBySiruta })
  // A UAT series' members show their own values; a group series' members carry the group's value, so only their names.
  const membersOf = (codes: readonly string[]): MemberRow[] =>
    codes.map((siruta) => {
      if (refused || model.activeSeriesDomain !== 'uat') return { siruta, name: nameOf(siruta) }
      const { value, excluded } = uatValue(siruta)
      const missing = readMapDecimal(value) === undefined
      return { siruta, name: nameOf(siruta), value: missing ? noDataText : formatAdvancedMapAnalyticsSeriesValue(value, unit), missing, excluded }
    })
  const ownOf = (siruta: string, name: string): MapViewerHover => refused ? refusedSeriesHover(name) : buildUatHover({ name, unit, noDataText, ...uatValue(siruta) })
  // The warnings of the active series and of the series it is made from, in the site's words.
  const noted = notedSeriesIds(model)
  const notesFor = (codes: ReadonlySet<string>) => [
    ...new Set(
      model.warnings
        .filter((warning) => warning.sirutaCode !== undefined && codes.has(warning.sirutaCode) && (!warning.seriesId || noted.has(warning.seriesId)))
        .map(warningText)
        .filter((note): note is string => note !== null),
    ),
  ]

  if (selected.kind === 'group') {
    const group = workspace?.groups.find((entry) => entry.id === selected.groupId)
    if (!group) return null
    return { title: groupLabelOf(group), own: groupOf(group), members: membersOf(group.memberSirutaCodes), notes: notesFor(new Set(group.memberSirutaCodes)) }
  }

  const { siruta } = selected
  const properties = propertiesBySiruta.get(siruta)
  const county = model.mapViewType === 'UAT' && typeof properties?.county === 'string' ? properties.county.trim() || undefined : undefined
  const group = workspace?.groups.find((entry) => entry.memberSirutaCodes.includes(siruta))
  const title = nameOf(siruta)
  const cui = model.mapViewType === 'UAT' ? getEntityCuiFromUatProperties(properties) : undefined
  return {
    title,
    entityCui: cui && /^[1-9]\d*$/.test(cui) ? cui : undefined,
    budgetPeriod: budgetPeriodText(model.activeSeriesId, model.mapState.series),
    county,
    own: !group || model.activeSeriesDomain === 'uat' ? ownOf(siruta, title) : undefined,
    group: group ? groupOf(group) : undefined,
    members: group ? membersOf(group.memberSirutaCodes) : [],
    note: model.notesBySiruta.get(siruta),
    notes: notesFor(new Set([siruta])),
  }
}

export function MapViewerDetails({ model, selected, onClose, placement = 'panel', className }: Readonly<MapViewerDetailsProps>) {
  // The width is read from the browser after hydration (false on the server, where nothing is selected anyway).
  const wide = useMediaQuery(WIDE)
  const content = useDetailsContent(model, selected)
  if (!content || !selected) return null
  const title = content.entityCui ? (
    <Link
      to="/entities/$cui"
      params={{ cui: content.entityCui }}
      search={entityYearSearch(content.budgetPeriod) as never}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded-sm underline decoration-current/40 underline-offset-4 hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content.title} <ExternalLink aria-hidden="true" className="inline size-3.5" />
    </Link>
  ) : content.title
  const groupKey = selected.kind === 'group' ? selected.groupId : selected.siruta

  if (placement === 'inline') {
    // The settings panel's selection: no ✕ (the panel has its own), a „Deselect" text button; the place under the name.
    // „Deselect", not „Clear": the catalogue's „Clear" is another page's „Șterge".
    const context = content.county ?? (selected.kind === 'group' ? model.activeGroupWorkspace?.label?.trim() || undefined : undefined)
    const unit = model.series.find((series) => series.id === model.activeSeriesId)?.unit
    return (
      <aside aria-label={content.title} data-placement={placement} className={className}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base font-semibold leading-tight break-words">{title}</h3>
            {context ? <p className="text-sm text-muted-foreground">{context}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mt-1.5 -mr-1 inline-flex min-h-8 shrink-0 items-center rounded-sm px-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t`Deselect`}
          </button>
        </div>
        <DetailsBody content={content} groupKey={groupKey} lead={{ unit, noDataColor: noDataColorOf(model.bins) }} />
      </aside>
    )
  }

  if (wide) {
    return (
      <aside aria-label={content.title} data-placement={placement} className={cn(placement === 'overlay' ? OVERLAY : PANEL, className)}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-tight break-words">{title}</h2>
            {content.county ? <p className="text-sm text-muted-foreground">{content.county}</p> : null}
          </div>
          <Button type="button" variant="ghost" size="icon" className="-mr-2 -mt-1 size-8 shrink-0" onClick={onClose} aria-label={t`Close`}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
        <DetailsBody content={content} groupKey={groupKey} />
      </aside>
    )
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" aria-describedby={undefined} closeLabel={t`Close`} closeClassName="size-11 grid place-items-center right-2 top-2" className="max-h-[85dvh] overflow-y-auto rounded-t-lg px-4 pb-6 pt-5">
        <SheetHeader className="mb-3 space-y-0 pr-10 text-left">
          <SheetTitle className="text-base leading-tight break-words">{title}</SheetTitle>
          {content.county ? <p className="text-sm text-muted-foreground">{content.county}</p> : null}
        </SheetHeader>
        <DetailsBody content={content} groupKey={groupKey} />
      </SheetContent>
    </Sheet>
  )
}
