import { describe, expect, it } from 'vitest'
import { AdvancedMapAnalyticsBinSchema, AdvancedMapAnalyticsBinsPresetConfigSchema } from '@/schemas/advanced-map-analytics'
import { classifySeriesValues } from '@/lib/map-bins/bins'
import type { UatFeature } from '@/components/maps/interfaces'
import { buildPublicMapFeatureStyle } from '@/features/advanced-map-analytics/components/map-analytics-public-view-helpers'
import { buildFillPaint, collectFeatureStyles, fitBoundsCamera } from './engine-compare.style'

const NO_DATA = { color: '#cccccc', opacity: 0.7 }

function feature(natcode: string): UatFeature {
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [] }, properties: { natcode, name: `UAT ${natcode}` } } as unknown as UatFeature
}

describe('buildFillPaint', () => {
  it('sends a code without a style to the no-data colour, not to a class', () => {
    const paint = buildFillPaint({
      styles: new Map([['1001', { fillColor: '#ff0000', fillOpacity: 0.7 }]]),
      noData: NO_DATA,
    })
    expect(paint.color).toEqual(['match', ['to-string', ['get', 'natcode']], ['1001'], '#ff0000', '#cccccc'])
  })

  it('sends a style without a fill colour to the no-data colour', () => {
    const paint = buildFillPaint({
      styles: new Map([
        ['1001', { fillColor: '#ff0000', fillOpacity: 0.7 }],
        ['1002', { fillOpacity: 0.7 }],
      ]),
      noData: NO_DATA,
    })
    expect(paint.color).toEqual(['match', ['to-string', ['get', 'natcode']], ['1001'], '#ff0000', '#cccccc'])
  })

  it('puts the codes of one colour in one arm', () => {
    const paint = buildFillPaint({
      styles: new Map([
        ['1001', { fillColor: '#ff0000', fillOpacity: 0.7 }],
        ['1002', { fillColor: '#00ff00', fillOpacity: 0.7 }],
        ['1003', { fillColor: '#ff0000', fillOpacity: 0.7 }],
      ]),
      noData: NO_DATA,
    })
    expect(paint.color).toEqual(['match', ['to-string', ['get', 'natcode']], ['1001', '1003'], '#ff0000', ['1002'], '#00ff00', '#cccccc'])
    expect(paint.opacity).toBe(0.7)
  })

  it('matches opacities only where they differ from the no-data opacity', () => {
    const paint = buildFillPaint({
      styles: new Map([
        ['1001', { fillColor: '#ff0000', fillOpacity: 0.7 }],
        ['1002', { fillColor: '#cccccc', fillOpacity: 0.1 }],
      ]),
      noData: NO_DATA,
    })
    expect(paint.opacity).toEqual(['match', ['to-string', ['get', 'natcode']], ['1002'], 0.1, 0.7])
  })

  it('is the no-data colour alone when nothing has a colour', () => {
    const paint = buildFillPaint({ styles: new Map(), noData: NO_DATA })
    expect(paint).toEqual({ color: '#cccccc', opacity: 0.7 })
  })

  it('gives a UAT with a missing value the no-data colour on the public view styles, never the lowest class', () => {
    const lowest = AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: 100, label: 'low', color: '#ff0000' })
    const highest = AdvancedMapAnalyticsBinSchema.parse({ min: 100, max: null, label: 'high', color: '#00ff00' })
    const config = AdvancedMapAnalyticsBinsPresetConfigSchema.parse({ bins: [lowest, highest], noData: { color: '#abcdef' } })
    const values = new Map<string, number | undefined>([
      ['1001', 50],
      ['1002', 150],
      ['1003', undefined],
    ])
    const styleOf = buildPublicMapFeatureStyle({
      binsCanApply: true,
      binsClassification: classifySeriesValues(values, config),
      activeNoDataConfig: config.noData,
      isContinuousIntervalMode: false,
      colorRange: { min: '0', max: '0' },
      values,
    })
    const styles = collectFeatureStyles({
      features: [feature('1001'), feature('1002'), feature('1003'), feature('1004')],
      styleOf: (uat) => styleOf(uat, new Map()),
    })
    const paint = buildFillPaint({ styles, noData: { color: config.noData.color, opacity: 0.7 } })
    if (typeof paint.color === 'string') throw new Error('expected a match expression')
    const expression = paint.color as unknown as readonly unknown[]
    const arms = expression.slice(2, -1)
    const colourOf = (code: string) => {
      for (let i = 0; i < arms.length; i += 2) if ((arms[i] as string[]).includes(code)) return arms[i + 1]
      return expression[expression.length - 1]
    }
    expect(colourOf('1001')).toBe('#ff0000')
    expect(colourOf('1002')).toBe('#00ff00')
    expect(colourOf('1003')).toBe('#abcdef')
    expect(colourOf('1004')).toBe('#abcdef')
  })
})

describe('collectFeatureStyles', () => {
  it('skips features without a code', () => {
    const styles = collectFeatureStyles({
      features: [feature('1001'), feature('')],
      styleOf: () => ({ fillColor: '#ff0000', fillOpacity: 0.7 }),
    })
    expect([...styles.keys()]).toEqual(['1001'])
  })
})

describe('fitBoundsCamera', () => {
  it('fits the whole world width in one 512 px tile at zoom 0', () => {
    const camera = fitBoundsCamera({ bounds: [[-180, -10], [180, 10]], width: 512, height: 10_000 })
    expect(camera.zoom).toBeCloseTo(0, 6)
    expect(camera.center.lng).toBeCloseTo(0, 6)
    expect(camera.center.lat).toBeCloseTo(0, 6)
  })

  it('takes the tighter of width and height', () => {
    const wide = fitBoundsCamera({ bounds: [[20.2, 43.6], [29.8, 48.3]], width: 4000, height: 480 })
    const tall = fitBoundsCamera({ bounds: [[20.2, 43.6], [29.8, 48.3]], width: 360, height: 4000 })
    const both = fitBoundsCamera({ bounds: [[20.2, 43.6], [29.8, 48.3]], width: 360, height: 480 })
    expect(both.zoom).toBeCloseTo(Math.min(wide.zoom, tall.zoom), 6)
  })

  it('gains one zoom level when the frame doubles', () => {
    const small = fitBoundsCamera({ bounds: [[20.2, 43.6], [29.8, 48.3]], width: 640, height: 480 })
    const large = fitBoundsCamera({ bounds: [[20.2, 43.6], [29.8, 48.3]], width: 1280, height: 960 })
    expect(large.zoom - small.zoom).toBeCloseTo(1, 6)
  })

  it('centres on the Mercator middle, north of the arithmetic middle latitude', () => {
    const camera = fitBoundsCamera({ bounds: [[20.2, 43.6], [29.8, 48.3]], width: 1280, height: 480 })
    expect(camera.center.lng).toBeCloseTo(25, 6)
    expect(camera.center.lat).toBeGreaterThan((43.6 + 48.3) / 2)
    expect(camera.center.lat).toBeLessThan(48.3)
  })
})
