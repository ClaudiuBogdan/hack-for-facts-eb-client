import type { MapViewerBins } from '@/features/map-viewer/model/map-viewer-model'
import { createDefaultAdvancedMapAnalyticsBinsPreset } from '@/schemas/advanced-map-analytics'

/**
 * `&dark=1`, prototype only: the TEST map in a dark sequential palette, to judge the editorial title's contrast over
 * dark fills. The app has no dark preset (its gradients run from pale yellow), so this one is made here: from a dusk
 * violet to near-black. Classes are recoloured in their order, lightest first; a map without classes is coloured along
 * the same ramp as a continuous gradient. The no-data colour is kept.
 */

export const DARK_RAMP = { startColor: '#4a4580', endColor: '#0c0b1d' } as const

const channels = (hex: string): [number, number, number] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number, number]
const toHex = (value: number) => Math.round(value).toString(16).padStart(2, '0')

/** `count` colours from the ramp's start to its end. */
export function darkRamp(count: number): string[] {
  const start = channels(DARK_RAMP.startColor)
  const end = channels(DARK_RAMP.endColor)
  return Array.from({ length: count }, (_, index) => {
    const share = count === 1 ? 1 : index / (count - 1)
    return `#${start.map((from, channel) => toHex(from + ((end[channel] ?? from) - from) * share)).join('')}`
  })
}

export function withDarkPalette(bins: MapViewerBins): MapViewerBins {
  if (bins.binsCanApply) {
    const classes = bins.binsClassification.palette.filter((entry) => !entry.isNoData)
    const ramp = darkRamp(classes.length)
    const colourOf = new Map(classes.map((entry, index) => [entry.groupId, ramp[index] ?? entry.color]))
    const recolour = <T extends { readonly groupId: string; readonly isNoData: boolean; readonly color: string }>(entry: T): T =>
      entry.isNoData ? entry : { ...entry, color: colourOf.get(entry.groupId) ?? entry.color }
    return {
      ...bins,
      binsClassification: {
        ...bins.binsClassification,
        palette: bins.binsClassification.palette.map(recolour),
        groupsBySiruta: new Map([...bins.binsClassification.groupsBySiruta].map(([key, entry]) => [key, recolour(entry)])),
      },
    }
  }
  const preset = bins.activeBinsPreset ?? createDefaultAdvancedMapAnalyticsBinsPreset('Dark')
  return { ...bins, activeBinsPreset: { ...preset, config: { ...preset.config, intervalMode: 'continuous', gradient: { ...DARK_RAMP } } } }
}
