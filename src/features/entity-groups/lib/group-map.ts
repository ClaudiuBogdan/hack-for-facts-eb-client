/**
 * The group page's map, its pure part: which members are on the UAT map, the frame that fits them, and the map state
 * that holds them as one (inactive) workspace. Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md;
 * reference: the prototype's `entity-group.map.tsx`.
 */
import bbox from '@turf/bbox'
import center from '@turf/center'
import type { Feature, FeatureCollection, GeoJsonObject } from 'geojson'

import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport'
import { parseAdvancedMapAnalyticsUrlState, type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics'
import type { GroupIdentity } from '../api/group-queries'

/** The workspace holding the group: the map card outlines it (`outlineGroupWorkspaceId`). */
export const GROUP_WORKSPACE_ID = 'entity-group'
const GROUP_ID = 'entity-group-members'

// ───────────────────────────────────────────────────── who is on the map ──

/** The SIRUTA codes the UAT GeoJSON holds (`natcode`), trimmed. */
export function geoJsonSirutaCodes(geoJson: GeoJsonObject | undefined): ReadonlySet<string> {
  if (geoJson?.type !== 'FeatureCollection') return new Set()
  return new Set((geoJson as FeatureCollection).features.map((feature) => String(feature.properties?.natcode ?? '').trim()).filter(Boolean))
}

/** The Bucharest City Hall's SIRUTA code: the UAT map draws the six sectors in its place. */
const BUCHAREST_CITY_HALL = '179132'

/** A UAT that is not a county, with a SIRUTA code: it could have a shape on the UAT map. */
export const isMapUat = (member: GroupIdentity) =>
  member.isUat === true && member.category !== 'uat_county' && member.territorialSirutaCode !== null && member.territorialSirutaCode !== BUCHAREST_CITY_HALL

/**
 * A member is on the map when it is a UAT (not a county) whose SIRUTA code has a shape in the UAT GeoJSON. County
 * councils and other institutions (hospitals, directorates) are off the map, and so is a code with no shape (the
 * Bucharest City Hall's).
 */
export function splitMembersByMap(
  members: readonly GroupIdentity[],
  codes: ReadonlySet<string>,
): { readonly on: readonly GroupIdentity[]; readonly off: readonly GroupIdentity[] } {
  const on: GroupIdentity[] = []
  const off: GroupIdentity[] = []
  for (const member of members) {
    if (isMapUat(member) && codes.has(member.territorialSirutaCode ?? '')) on.push(member)
    else off.push(member)
  }
  return { on, off }
}

// ──────────────────────────────────────────────────────────── viewport ──

// Local copy of `calculateEntityFeatureZoom` (src/components/entities/utils.ts, not exported): the same constants,
// so the group's frame fits as the entity page fits one territory. One difference: the frame is the map's measured
// width (capped at the entity page's 768), with a smaller margin on a phone, so a wide group is not cut at 360 px.
const MIN_FEATURE_BBOX_DELTA = 1e-6
const DEFAULT_ZOOM = 7
// Below the entity page's 5: far-apart members (Timișoara + Constanța) need about 4.8 on a 360 px phone.
const MIN_ZOOM = 4.5
const MAX_ZOOM = 10
const TILE_SIZE = 512
const MAX_LATITUDE = 85.05112878
export const VIEWPORT_WIDTH = 768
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
 * The selected map's state plus one workspace holding the group, not active: the series stay on the whole map, so
 * each locality keeps its own value, and the card draws the workspace as an outline (`outlineGroupWorkspaceId`).
 * Only codes with a shape go in: in the prototype a code with no shape gave the whole group no value.
 */
export function groupMapState(definition: AdvancedMapAnalyticsUrlState, label: string, sirutaCodes: readonly string[]): AdvancedMapAnalyticsUrlState {
  return parseAdvancedMapAnalyticsUrlState({
    ...definition,
    groupWorkspaces: [{ id: GROUP_WORKSPACE_ID, key: GROUP_WORKSPACE_ID, label, groups: [{ id: GROUP_ID, label, memberSirutaCodes: [...sirutaCodes] }] }],
  })
}
