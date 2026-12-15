import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson'
import { resolveGeoJsonAssetUrl, type MapViewType } from '@/hooks/useGeoJson'
import { readPublicAsset } from '../assets'

export type Boundary = { readonly code: string; readonly path: string }
const geometry = new Map<MapViewType, Boundary[]>()

// Fixed national frame, with longitude scaled at Romania's middle latitude.
export async function boundaries(type: MapViewType) {
  const cached = geometry.get(type)
  if (cached) return cached
  const bytes = await readPublicAsset(resolveGeoJsonAssetUrl(type).slice(1))
  const collection: FeatureCollection<Polygon | MultiPolygon, { natcode?: string; mnemonic?: string }> = JSON.parse(bytes.toString())
  const paths = collection.features.map(({ properties, geometry }) => {
    const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat()
    const path = rings.map(ring => 'M' + ring.map(([x, y]) =>
      `${((x! - 20) * 69).toFixed(1)},${((48.65 - y!) * 98).toFixed(1)}`).join(' ') + 'Z').join('')
    return { code: String(properties.natcode ?? properties.mnemonic), path }
  })
  geometry.set(type, paths)
  return paths
}
