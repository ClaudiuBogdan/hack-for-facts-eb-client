import { describe, expect, it } from 'vitest'
import type { MapViewerBins } from '@/features/map-viewer/model/map-viewer-model'
import { DARK_RAMP, darkRamp, withDarkPalette } from './viewer-look.dark'

const LOW = { groupId: 'low', label: '0–10', color: '#fff7bc', isNoData: false }
const HIGH = { groupId: 'high', label: '10+', color: '#d7301f', isNoData: false }
const NONE = { groupId: 'none', label: 'Fără date', color: '#cccccc', isNoData: true }

describe('withDarkPalette', () => {
  it('recolours classes along the dark ramp in their order, the map’s units with them, and keeps no-data', () => {
    const bins: MapViewerBins = {
      activeBinsPreset: undefined,
      binsCanApply: true,
      activeNoDataConfig: undefined,
      binsClassification: { palette: [LOW, HIGH, NONE], groupsBySiruta: new Map([['1001', HIGH], ['1002', NONE]]), warnings: [] },
    }
    const dark = withDarkPalette(bins).binsClassification
    expect(dark.palette.map((entry) => entry.color)).toEqual([DARK_RAMP.startColor, DARK_RAMP.endColor, '#cccccc'])
    expect(dark.groupsBySiruta.get('1001')?.color).toBe(DARK_RAMP.endColor)
    expect(dark.groupsBySiruta.get('1002')?.color).toBe('#cccccc')
  })

  it('colours a map without classes as a continuous dark gradient', () => {
    const bins: MapViewerBins = {
      activeBinsPreset: undefined,
      binsCanApply: false,
      activeNoDataConfig: undefined,
      binsClassification: { palette: [], groupsBySiruta: new Map(), warnings: [] },
    }
    const config = withDarkPalette(bins).activeBinsPreset?.config
    expect(config?.intervalMode).toBe('continuous')
    expect(config?.gradient).toEqual(DARK_RAMP)
  })

  it('makes a ramp of the asked length, from its start to its end', () => {
    expect(darkRamp(3)).toEqual([DARK_RAMP.startColor, '#2b284f', DARK_RAMP.endColor])
  })
})
