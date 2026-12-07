import type { FeatureCollection, GeoJsonObject, Geometry } from 'geojson'
import { createIsomorphicFn } from '@tanstack/react-start'
import { resolveUatDisplayTitle } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-uat-properties'
import type { UatProperties } from '@/components/maps/interfaces'
import { adaptMapBoundaryData } from '@/features/advanced-map-analytics/map-boundary-data'
import { resolveGeoJsonAssetUrl, type MapViewType } from '@/hooks/useGeoJson'
import { mapViewerUatNamesQueryKey } from '../map/map-viewer-warmup'

/**
 * The UATs' (or counties') names and counties by SIRUTA, which the table's rows are named by.
 *
 * In the browser they come from the shapes file the map loads anyway (`useGeoJsonData`). The server never loads that
 * file into the query cache: it would travel to the browser inside the page (400 KB compressed). For the one case where
 * the server renders the table's rows (spec §12: the Table view opened by the address, every value in the public read's
 * bundle) the route reads the names alone, from the same file on disk, under their own key: `[code, name, county]`
 * triples, a fraction of the shapes' size, read once per server process.
 */

export interface MapViewerUatName {
  readonly uatName: string
  readonly countyName: string
}

/** One UAT's entry as the server hands it over: plain data, so it travels in the page as it is. */
export type MapViewerUatNameEntry = readonly [code: string, name: string, county: string]

/** The names in a shapes file, as the table names its rows (a UAT with no name reads „UAT <code>"). */
export function uatNamesFromShapes(data: GeoJsonObject | undefined, mapViewType: MapViewType): Map<string, MapViewerUatName> {
  const shapes = adaptMapBoundaryData(data, mapViewType)
  const features = shapes?.type === 'FeatureCollection' ? (shapes as FeatureCollection<Geometry | null, UatProperties | null>).features : []
  const byCode = new Map<string, MapViewerUatName>()
  for (const feature of features) {
    const code = String(feature.properties?.natcode ?? '').trim()
    if (!code) continue
    const properties = feature.properties ?? undefined
    byCode.set(code, {
      uatName: resolveUatDisplayTitle(properties, `UAT ${code}`),
      countyName: typeof properties?.county === 'string' ? properties.county.trim() : '',
    })
  }
  return byCode
}

export function uatNameEntries(names: ReadonlyMap<string, MapViewerUatName>): MapViewerUatNameEntry[] {
  return [...names].map(([code, name]) => [code, name.uatName, name.countyName] as const)
}

export function uatNamesFromEntries(entries: readonly MapViewerUatNameEntry[]): Map<string, MapViewerUatName> {
  return new Map(entries.map(([code, uatName, countyName]) => [code, { uatName, countyName }]))
}

const serverNames = new Map<MapViewType, Promise<MapViewerUatNameEntry[]>>()

/**
 * The server's read of the names, from the public shapes file on disk (a built server serves it from `.output/public`,
 * a source checkout from `public`). Kept for the process: the file is immutable (a dated name). In the browser there is
 * nothing to read: the table derives the names from the shapes it loads.
 */
export const readServerUatNames = createIsomorphicFn()
  .client(async (_mapViewType: MapViewType): Promise<MapViewerUatNameEntry[]> => {
    throw new Error('The UAT names are read on the server only.')
  })
  .server((mapViewType: MapViewType): Promise<MapViewerUatNameEntry[]> => {
    const known = serverNames.get(mapViewType)
    if (known) return known
    const read = (async () => {
      const [{ readFile }, { resolve }] = await Promise.all([import('node:fs/promises'), import('node:path')])
      const name = resolveGeoJsonAssetUrl(mapViewType).replace(/^\/+/u, '')
      const text = await readFile(resolve('.output/public', name), 'utf8').catch(() => readFile(resolve('public', name), 'utf8'))
      return uatNameEntries(uatNamesFromShapes(JSON.parse(text) as GeoJsonObject, mapViewType))
    })()
    // A failed read is tried again by the next request.
    read.catch(() => serverNames.delete(mapViewType))
    serverNames.set(mapViewType, read)
    return read
  })

export function mapViewerUatNamesQueryOptions(mapViewType: MapViewType) {
  return {
    // The shapes file's dated name is the server's to read: a new file is a new deploy, and a new server process.
    queryKey: mapViewerUatNamesQueryKey(mapViewType),
    queryFn: () => readServerUatNames(mapViewType),
    staleTime: Number.POSITIVE_INFINITY,
  }
}
