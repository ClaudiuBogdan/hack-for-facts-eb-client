import { layersFrom } from './d02.rings.data'
import type { RingsData } from './d02.rings.painter'

/** Per territory: the core and, per UAT listed, its ring there. */
interface Territory {
  readonly core: number
  readonly listed: ReadonlyMap<number, 1 | 2>
}

export interface MapData extends RingsData {
  readonly residents: readonly number[]
  readonly territories: readonly Territory[]
  /** Per UAT, the territories that name it, as core or on a list. */
  readonly memberOf: readonly (readonly number[])[]
}

let dataRequest: Promise<MapData> | null = null

export function loadData(): Promise<MapData> {
  dataRequest ??= Promise.all([import('@/components/maps/uat/uat-map-geometry'), import('./d02.rings.layers')]).then(
    ([{ UAT_MAP_GEOMETRY: geometry }, module]) => {
      const layers = layersFrom(module.RING_LAYERS, module.RING_RESIDENTS)
      const memberOf: number[][] = geometry.paths.map(() => [])
      const territories = module.TERRITORIES.map(([core, first, second], territory) => {
        const listed = new Map<number, 1 | 2>()
        for (const index of second) listed.set(index, 2)
        for (const index of first) listed.set(index, 1)
        for (const index of [core, ...listed.keys()]) memberOf[index]?.push(territory)
        return { core, listed }
      })
      // The wave: per layer, how far a UAT lies from the nearest municipality that lists it at that ring.
      const label = (index: number) => [geometry.labels[3 * index] ?? 0, geometry.labels[3 * index + 1] ?? 0] as const
      const distance = new Float32Array(layers.length).fill(Infinity)
      for (const { core, listed } of territories) {
        const [cx, cy] = label(core)
        for (const [index, ring] of listed) {
          if (layers[index] !== ring) continue
          const [x, y] = label(index)
          distance[index] = Math.min(distance[index] ?? Infinity, Math.hypot(x - cx, y - cy))
        }
      }
      const wave = new Float32Array(layers.length)
      for (const ring of [1, 2]) {
        let low = Infinity
        let high = 0
        layers.forEach((layer, index) => {
          if (layer !== ring) return
          low = Math.min(low, distance[index] ?? 0)
          high = Math.max(high, distance[index] ?? 0)
        })
        layers.forEach((layer, index) => {
          if (layer === ring) wave[index] = high > low ? ((distance[index] ?? low) - low) / (high - low) : 0
        })
      }
      return { geometry, layers, wave, residents: module.RING_RESIDENTS, territories, memberOf }
    },
    (error: unknown) => {
      dataRequest = null
      throw error
    },
  )
  return dataRequest
}

/** The territories a UAT is in, drawn as one outline each (only the rings on show), and the UAT itself. */
