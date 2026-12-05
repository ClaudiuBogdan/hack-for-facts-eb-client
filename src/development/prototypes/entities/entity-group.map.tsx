import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react'
import { t } from '@lingui/core/macro'
import bbox from '@turf/bbox'
import center from '@turf/center'
import type { Feature, FeatureCollection, GeoJsonObject } from 'geojson'
import { Minus, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport'
import { CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import {
  CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS,
  getChallengeEntityMapPreviewDefinition,
  type ChallengeEntityMapPreviewKey,
} from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { parseAdvancedMapAnalyticsUrlState, type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import { toReportTypeValue, type ReportPeriodInput } from '@/schemas/reporting'
import type { GroupIdentity } from './entity-group.data'
import { SectionError } from './entity-group.parts'
import type { GroupMeasure, GroupReportType } from './entity-group.state'

/** The entity page's map card, loaded only when the section renders (as `DeferredMapAnalyticsPublicPreviewCard`). */
const DeferredMapCard = lazy(() =>
  import('@/features/advanced-map-analytics/components/map-analytics-public-preview-card').then((module) => ({ default: module.MapAnalyticsPublicPreviewCard })),
)

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'
const GROUP_WORKSPACE_ID = 'entity-group'
const GROUP_ID = 'entity-group-members'

// ───────────────────────────────────────────────────── who is on the map ──

/** The SIRUTA codes the UAT GeoJSON holds (`natcode`), trimmed. */
export function geoJsonSirutaCodes(geoJson: GeoJsonObject | undefined): ReadonlySet<string> {
  if (geoJson?.type !== 'FeatureCollection') return new Set()
  return new Set((geoJson as FeatureCollection).features.map((feature) => String(feature.properties?.natcode ?? '').trim()).filter(Boolean))
}

/**
 * A member is on the map when it is a UAT (not a county) with a SIRUTA code the UAT GeoJSON holds. County councils
 * and other institutions (hospitals, directorates) are not on the map in this version.
 */
export function splitMembersByMap(members: readonly GroupIdentity[], codes: ReadonlySet<string>): { readonly on: readonly GroupIdentity[]; readonly off: readonly GroupIdentity[] } {
  const on: GroupIdentity[] = []
  const off: GroupIdentity[] = []
  for (const member of members) {
    const isMapUat = member.isUat === true && member.category !== 'uat_county' && member.territorialSirutaCode !== null && codes.has(member.territorialSirutaCode)
    if (isMapUat) on.push(member)
    else off.push(member)
  }
  return { on, off }
}

/** Could any member be on the map, before the GeoJSON is read: decides whether the section holds its room. */
const isMapUat = (member: GroupIdentity) => member.isUat === true && member.category !== 'uat_county' && member.territorialSirutaCode !== null
const mayBeOnMap = (members: readonly GroupIdentity[]) => members.some(isMapUat)

// ──────────────────────────────────────────────────────────── viewport ──

// Local copy of `calculateEntityFeatureZoom` (src/components/entities/utils.ts, not exported): the same constants,
// so the group's frame fits as the entity page fits one territory. One difference: the frame is the map's measured
// width (capped at the entity page's 768), with a smaller margin on a phone, so a wide group is not cut at 360 px.
const MIN_FEATURE_BBOX_DELTA = 1e-6
const DEFAULT_ZOOM = 7
const MIN_ZOOM = 5
const MAX_ZOOM = 10
const TILE_SIZE = 512
const MAX_LATITUDE = 85.05112878
const VIEWPORT_WIDTH = 768
const VIEWPORT_HEIGHT = 420
const VIEWPORT_PADDING = 72
const NARROW_VIEWPORT_WIDTH = 480
const NARROW_VIEWPORT_PADDING = 28

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
const mercatorX = (longitude: number) => (longitude + 180) / 360
const mercatorY = (latitude: number) => {
  const radians = (clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE) * Math.PI) / 180
  return (1 - Math.log(Math.tan(Math.PI / 4 + radians / 2)) / Math.PI) / 2
}

function fitZoom([minLon, minLat, maxLon, maxLat]: readonly number[], mapWidth: number): number {
  if (![minLon, minLat, maxLon, maxLat].every((value) => value !== undefined && Number.isFinite(value))) return DEFAULT_ZOOM
  const frameWidth = Math.min(mapWidth, VIEWPORT_WIDTH)
  const padding = frameWidth < NARROW_VIEWPORT_WIDTH ? NARROW_VIEWPORT_PADDING : VIEWPORT_PADDING
  const width = Math.max(1, frameWidth - padding * 2)
  const height = Math.max(1, VIEWPORT_HEIGHT - VIEWPORT_PADDING * 2)
  const xDiff = Math.max(Math.abs(mercatorX(maxLon ?? 0) - mercatorX(minLon ?? 0)), MIN_FEATURE_BBOX_DELTA)
  const yDiff = Math.max(Math.abs(mercatorY(maxLat ?? 0) - mercatorY(minLat ?? 0)), MIN_FEATURE_BBOX_DELTA)
  const zoom = Math.min(Math.log2(height / (TILE_SIZE * yDiff)), Math.log2(width / (TILE_SIZE * xDiff)))
  return Number.isFinite(zoom) ? clamp(zoom, MIN_ZOOM, MAX_ZOOM) : DEFAULT_ZOOM
}

/** The on-map members' combined frame: centre `[lat, lon]` (turf gives `[lon, lat]`) and the fitting zoom. */
export function groupViewport(geoJson: GeoJsonObject | undefined, codes: readonly string[], mapWidth: number): PublicMapViewport | null {
  if (geoJson?.type !== 'FeatureCollection' || codes.length === 0) return null
  const wanted = new Set(codes)
  const features = (geoJson as FeatureCollection).features.filter((feature): feature is Feature => wanted.has(String(feature.properties?.natcode ?? '').trim()))
  if (features.length === 0) return null
  const collection: FeatureCollection = { type: 'FeatureCollection', features }
  const [longitude, latitude] = center(collection).geometry.coordinates
  if (longitude === undefined || latitude === undefined || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  return { mapCenter: [latitude, longitude], mapZoom: fitZoom(bbox(collection), mapWidth) }
}

// ────────────────────────────────────────────────────────── map state ──

/**
 * Only codes with a shape on the map go into the group: tried 5 Dec with the Bucharest City Hall's code (no shape)
 * added, and the map then gave the whole group no value (legend „0 RON", no fill).
 *
 * How the group goes into the map state. `active`: one workspace holding one group (the on-map members), active, so
 * the editor's own outline is drawn; the editor then shows only the active workspace's series, so each series is
 * scoped to it (`groupWorkspaceId`), as the editor scopes a series created inside a workspace, and every member shows
 * the group's value (the members' sum). `inactive`: the workspace is there but not active: no outline, each UAT its
 * own value. Per inhabitant the map would add the members' per-inhabitant values, so that measure stays `inactive`.
 */
export type GroupWorkspaceMode = 'active' | 'inactive'

export function groupMapState(definition: AdvancedMapAnalyticsUrlState, label: string, sirutaCodes: readonly string[], mode: GroupWorkspaceMode): AdvancedMapAnalyticsUrlState {
  return parseAdvancedMapAnalyticsUrlState({
    ...definition,
    series: mode === 'active' ? definition.series.map((series) => ({ ...series, groupWorkspaceId: GROUP_WORKSPACE_ID })) : definition.series,
    groupWorkspaces: [{ id: GROUP_WORKSPACE_ID, key: GROUP_WORKSPACE_ID, label, groups: [{ id: GROUP_ID, label, memberSirutaCodes: [...sirutaCodes] }] }],
    ...(mode === 'active' ? { activeGroupWorkspaceId: GROUP_WORKSPACE_ID } : {}),
  })
}

// ───────────────────────────────────────────────────────────── section ──

function MapFallback({ description }: { readonly description?: string }) {
  const text = description?.replace(/\*\*/g, '').trim()
  return (
    <Card className="overflow-hidden rounded-[28px] border-border/50">
      <CardContent className="flex h-[420px] flex-col items-center justify-center gap-1 p-6 sm:h-[460px]">
        <LoadingSpinner />
        {text ? <p className="line-clamp-3 max-w-md text-center text-sm text-muted-foreground">{text}</p> : <span className="sr-only">{t`Se încarcă harta...`}</span>}
      </CardContent>
    </Card>
  )
}

/** „Municipiul Bucuresti", „A, B, C și încă 2". */
function offMapNames(off: readonly GroupIdentity[]): string {
  const names = off.map((member) => formatEntityDisplayName(member.name, 'ro'))
  if (names.length <= 3) return names.join(', ')
  const rest = names.length - 3
  return t`${names.slice(0, 3).join(', ')} și încă ${rest}`
}

export function GroupMapSection({
  members,
  title,
  reportPeriod,
  year,
  reportType,
  measure,
  periodLabel,
  mapKey,
  onMapKeyChange,
}: {
  readonly members: readonly GroupIdentity[]
  readonly title: string
  /** Memoised by the page: the card resets its state whenever this changes identity. */
  readonly reportPeriod: ReportPeriodInput
  readonly year: number
  readonly reportType: GroupReportType
  readonly measure: GroupMeasure
  readonly periodLabel: string
  readonly mapKey: ChallengeEntityMapPreviewKey
  readonly onMapKeyChange: (key: ChallengeEntityMapPreviewKey) => void
}) {
  const workspaceMode: GroupWorkspaceMode = measure === 'per_capita' ? 'inactive' : 'active'
  const possible = mayBeOnMap(members)
  const geo = useGeoJsonData('UAT', { enabled: possible })
  const codes = useMemo(() => geoJsonSirutaCodes(geo.data), [geo.data])
  const { on, off } = useMemo(() => splitMembersByMap(members, codes), [members, codes])
  const sirutaKey = on.map((member) => member.territorialSirutaCode).join(',')
  const sirutaCodes = useMemo(() => (sirutaKey === '' ? [] : sirutaKey.split(',')), [sirutaKey])
  // The section's own width, read once it is in the page: the frame the group is fitted to.
  const [mapWidth, setMapWidth] = useState<number | null>(null)
  const measureWidth = useCallback((node: HTMLDivElement | null) => {
    if (node) setMapWidth(node.clientWidth > 0 ? node.clientWidth : VIEWPORT_WIDTH)
  }, [])
  const fitted = useMemo(() => (mapWidth === null ? null : groupViewport(geo.data, sirutaCodes, mapWidth)), [geo.data, sirutaCodes, mapWidth])

  // Seeded once (the section remounts per group), then the reader's own pan and zoom win, as on the entity page.
  const [viewport, setViewport] = useState<PublicMapViewport | null>(null)
  useEffect(() => {
    if (viewport === null && fitted !== null) setViewport(fitted)
  }, [fitted, viewport])
  const onViewportChange = (next: PublicMapViewport) =>
    setViewport((previous) => {
      const merged = { mapZoom: next.mapZoom ?? previous?.mapZoom, mapCenter: next.mapCenter ?? previous?.mapCenter }
      return previous && previous.mapZoom === merged.mapZoom && previous.mapCenter?.[0] === merged.mapCenter?.[0] && previous.mapCenter?.[1] === merged.mapCenter?.[1] ? previous : merged
    })

  const [expanded, setExpanded] = useState(false)
  const switcherId = useId()
  const definition = getChallengeEntityMapPreviewDefinition(mapKey)
  const copy = definition.buildPreviewCopy({ selectedPeriodLabel: periodLabel, normalization: measure, currency: 'RON', inflationAdjusted: false, reportType })
  const mapState = useMemo(() => groupMapState(definition.mapState, title, sirutaCodes, workspaceMode), [definition, title, sirutaCodes, workspaceMode])

  if (!possible) return null
  if (geo.isError) return <SectionError text={t`Nu am putut încărca harta.`} onRetry={() => void geo.refetch()} />
  if (geo.data !== undefined && on.length === 0) return null

  const ready = geo.data !== undefined && viewport !== null
  const visible = expanded ? CHALLENGE_ENTITY_MAP_PREVIEW_DEFINITIONS : [definition]

  return (
    <div
      ref={measureWidth}
      className="space-y-3"
      data-testid="entity-group-map"
      data-map-zoom={viewport?.mapZoom ?? ''}
      data-map-center={viewport?.mapCenter ? viewport.mapCenter.join(',') : ''}
      data-map-members={sirutaKey}
    >
      {ready ? (
        <Suspense fallback={<MapFallback description={copy.mapDescription} />}>
          <DeferredMapCard
            mapKey={`entity-group-${definition.key}`}
            mapDescription={copy.mapDescription}
            mapStateDefinition={mapState}
            reportPeriodOverride={reportPeriod}
            selectedYearOverride={year}
            reportTypeOverride={toReportTypeValue(reportType)}
            normalizationOverride={measure}
            currencyOverride="RON"
            inflationAdjustedOverride={false}
            mapNameOverride={copy.mapName}
            mapZoomOverride={viewport.mapZoom}
            mapCenterOverride={viewport.mapCenter}
            mapViewType="UAT"
            onMapViewportChange={onViewportChange}
          />
        </Suspense>
      ) : (
        <MapFallback description={copy.mapDescription} />
      )}

      {workspaceMode === 'inactive' ? (
        <p className="text-sm text-muted-foreground" data-testid="entity-group-map-per-capita">
          {t`Pe locuitor, harta arată fiecare UAT cu valoarea lui, fără conturul grupului: valorile pe locuitor ale membrilor nu se pot aduna.`}
        </p>
      ) : null}

      {off.length > 0 && geo.data !== undefined ? (
        <p className="text-sm text-muted-foreground" data-testid="entity-group-map-off">
          {t`${off.length} din ${members.length} instituții nu au un teritoriu pe hartă și nu intră în suma de pe hartă: ${offMapNames(off)}`}
        </p>
      ) : null}

      <div id={switcherId} className={CHALLENGE_ENTITY_VIEW_SHORTCUTS_CLASS_NAME}>
        {visible.map((entry) => (
          <Button key={entry.key} type="button" variant={entry.key === definition.key ? 'default' : 'outline'} size="sm" className={PILL} onClick={() => onMapKeyChange(entry.key)}>
            {entry.label}
          </Button>
        ))}
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="w-full rounded-full sm:w-9"
          onClick={() => setExpanded(!expanded)}
          aria-controls={switcherId}
          aria-expanded={expanded}
          aria-label={expanded ? t`Ascunde opțiunile hărții` : t`Arată opțiunile hărții`}
        >
          {expanded ? <Minus /> : <Plus />}
        </Button>
      </div>
    </div>
  )
}
