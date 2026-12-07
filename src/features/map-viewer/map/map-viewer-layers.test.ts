import { describe, expect, it } from 'vitest'
import type { Feature, Geometry } from 'geojson'
import { classifySeriesValues } from '@/lib/map-bins/bins'
import { AdvancedMapAnalyticsBinsPresetSchema, type AdvancedMapAnalyticsBinsPreset, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics'
import type { MapViewerBins, MapViewerGroupAggregate } from '../model/map-viewer-model'
import {
  boundsOfCodes,
  buildFillColor,
  buildFillPaint,
  buildGroupHover,
  FILL_OPACITY,
  LOADING_FILL_OPACITY,
  shouldApplyStartView,
  startViewKey,
  buildGroupOutlineFilter,
  buildMapHover,
  buildRenderKeys,
  buildUatHover,
  countyLabelPoints,
  labelPointOf,
  resolveStartCamera,
  type FillInputs,
} from './map-viewer-layers'
import { ROMANIA_BOUNDS } from '@/features/landing/lib/budget-map-style'

const NO_DATA = '#abcdef'
const LOWEST = '#ff0000'
const HIGHEST = '#00ff00'

function discretePreset(): AdvancedMapAnalyticsBinsPreset {
  return AdvancedMapAnalyticsBinsPresetSchema.parse({
    id: 'bins',
    label: 'Bins',
    config: {
      intervalMode: 'discrete',
      bins: [
        { id: 'low', min: 0, max: 100, label: 'low', color: LOWEST },
        { id: 'high', min: 100, max: null, label: 'high', color: HIGHEST },
      ],
      noData: { color: NO_DATA, label: 'Fără date', showInTooltip: true },
    },
  })
}

function continuousPreset(): AdvancedMapAnalyticsBinsPreset {
  return AdvancedMapAnalyticsBinsPresetSchema.parse({
    id: 'gradient',
    label: 'Gradient',
    config: {
      intervalMode: 'continuous',
      bins: [],
      noData: { color: NO_DATA, label: 'Fără date', showInTooltip: true },
      gradient: { startColor: '#000000', endColor: '#ffffff' },
      continuousPercentiles: { min: 0, max: 100 },
    },
  })
}

/** The bins as the model hands them, classified over `classified` (by SIRUTA or by group id). */
function discreteBins(classified: Map<string, string | number | undefined>): MapViewerBins {
  const preset = discretePreset()
  return { activeBinsPreset: preset, binsClassification: classifySeriesValues(classified, preset.config), binsCanApply: true, activeNoDataConfig: preset.config.noData }
}

function continuousBins(): MapViewerBins {
  const preset = continuousPreset()
  return { activeBinsPreset: preset, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: preset.config.noData }
}

function noPresetBins(): MapViewerBins {
  return { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined }
}

function workspace(groups: ReadonlyArray<{ id: string; members: string[] }>, id = 'ws-a'): MapGroupWorkspace {
  return {
    id,
    key: id,
    label: id,
    groups: groups.map((group) => ({ id: group.id, label: `Group ${group.id}`, memberSirutaCodes: group.members })),
  } as unknown as MapGroupWorkspace
}

/** The colour a `match` expression (or a plain colour) gives `code`. */
function colourOf(paint: unknown, code: string): unknown {
  if (typeof paint === 'string') return paint
  const expression = paint as readonly unknown[]
  expect(expression[0]).toBe('match')
  const arms = expression.slice(2, -1)
  for (let i = 0; i < arms.length; i += 2) if ((arms[i] as string[]).includes(code)) return arms[i + 1]
  return expression[expression.length - 1]
}

function uatInputs(values: Map<string, string | number | undefined>, bins: MapViewerBins): FillInputs {
  return { valuesBySiruta: values, groupAggregates: new Map(), activeGroupWorkspace: undefined, bins }
}

describe('buildGroupOutlineFilter', () => {
  it('holds only the active set’s group ids', () => {
    const active = workspace([
      { id: 'g-a', members: ['1001'] },
      { id: 'g-b', members: ['1002'] },
    ])
    expect(buildGroupOutlineFilter(active)).toEqual(['in', ['get', 'groupId'], ['literal', ['g-a', 'g-b']]])
  })

  it('matches nothing without an active set', () => {
    expect(buildGroupOutlineFilter(undefined)).toEqual(['in', ['get', 'groupId'], ['literal', []]])
  })
})

describe('buildFillColor', () => {
  it('gives a missing value the no-data colour, never the lowest class (discrete bins)', () => {
    const values = new Map<string, string | number | undefined>([
      ['1001', 50],
      ['1002', 150],
      ['1003', undefined],
    ])
    const paint = buildFillColor(uatInputs(values, discreteBins(values)))
    expect(colourOf(paint, '1001')).toBe(LOWEST)
    expect(colourOf(paint, '1002')).toBe(HIGHEST)
    expect(colourOf(paint, '1003')).toBe(NO_DATA)
    expect(colourOf(paint, '1004')).toBe(NO_DATA)
  })

  it('gives a missing value the no-data colour on a continuous gradient', () => {
    const values = new Map<string, string | number | undefined>([
      ['1001', 0],
      ['1002', 100],
      ['1003', undefined],
    ])
    const paint = buildFillColor(uatInputs(values, continuousBins()))
    expect(colourOf(paint, '1001')).toBe('#000000')
    expect(colourOf(paint, '1002')).toBe('#ffffff')
    expect(colourOf(paint, '1003')).toBe(NO_DATA)
  })

  it('gives a missing value the no-data colour without a bins preset, and a zero a colour', () => {
    const values = new Map<string, string | number | undefined>([
      ['1001', 0],
      ['1002', 100],
      ['1003', undefined],
    ])
    const paint = buildFillColor(uatInputs(values, noPresetBins()))
    expect(colourOf(paint, '1003')).toBe('#cccccc')
    expect(colourOf(paint, '1001')).not.toBe('#cccccc')
    expect(colourOf(paint, '1002')).not.toBe('#cccccc')
  })

  it('colours a group’s members with the group’s class', () => {
    const active = workspace([
      { id: 'g-a', members: ['1001', '1002'] },
      { id: 'g-b', members: ['1003'] },
    ])
    const groupAggregates = new Map<string, MapViewerGroupAggregate>([
      ['g-a', { value: '50', status: 'complete' }],
      ['g-b', { value: '150', status: 'complete' }],
    ])
    const bins = discreteBins(new Map([['g-a', '50'], ['g-b', '150']]))
    const paint = buildFillColor({ valuesBySiruta: new Map([['1004', 150]]), groupAggregates, activeGroupWorkspace: active, bins })
    expect(colourOf(paint, '1001')).toBe(LOWEST)
    expect(colourOf(paint, '1002')).toBe(LOWEST)
    expect(colourOf(paint, '1003')).toBe(HIGHEST)
    // Not a member of the active set: the groups are what is coloured.
    expect(colourOf(paint, '1004')).toBe(NO_DATA)
  })

  it('gives a filtered group the no-data colour, even where its value has a class (discrete bins)', () => {
    const active = workspace([
      { id: 'g-a', members: ['1001'] },
      { id: 'g-b', members: ['1002'] },
    ])
    const groupAggregates = new Map<string, MapViewerGroupAggregate>([
      ['g-a', { value: '50', status: 'complete', filtered: true }],
      ['g-b', { value: '150', status: 'complete' }],
    ])
    // Classified from the raw values, so only the builder's own rule keeps the filtered group uncoloured.
    const bins = discreteBins(new Map([['g-a', '50'], ['g-b', '150']]))
    const paint = buildFillColor({ valuesBySiruta: new Map(), groupAggregates, activeGroupWorkspace: active, bins })
    expect(colourOf(paint, '1001')).toBe(NO_DATA)
    expect(colourOf(paint, '1002')).toBe(HIGHEST)
  })

  it('gives a filtered group the no-data colour on a continuous gradient', () => {
    const active = workspace([
      { id: 'g-a', members: ['1001'] },
      { id: 'g-b', members: ['1002'] },
      { id: 'g-c', members: ['1003'] },
    ])
    const groupAggregates = new Map<string, MapViewerGroupAggregate>([
      ['g-a', { value: '0', status: 'complete' }],
      ['g-b', { value: '100', status: 'complete' }],
      ['g-c', { value: '50', status: 'complete', filtered: true }],
    ])
    const paint = buildFillColor({ valuesBySiruta: new Map([['1003', 50]]), groupAggregates, activeGroupWorkspace: active, bins: continuousBins() })
    expect(colourOf(paint, '1001')).toBe('#000000')
    expect(colourOf(paint, '1002')).toBe('#ffffff')
    expect(colourOf(paint, '1003')).toBe(NO_DATA)
  })

  it('puts a SIRUTA listed in two groups in one arm only', () => {
    const active = workspace([
      { id: 'g-a', members: ['1001', '1002'] },
      { id: 'g-b', members: ['1002', '1003'] },
    ])
    const groupAggregates = new Map<string, MapViewerGroupAggregate>([
      ['g-a', { value: '50', status: 'complete' }],
      ['g-b', { value: '150', status: 'complete' }],
    ])
    const bins = discreteBins(new Map([['g-a', '50'], ['g-b', '150']]))
    const paint = buildFillColor({ valuesBySiruta: new Map(), groupAggregates, activeGroupWorkspace: active, bins }) as unknown as readonly unknown[]
    const codes = paint.slice(2, -1).filter((_, i) => i % 2 === 0).flat()
    expect(codes.filter((code) => code === '1002')).toHaveLength(1)
    expect(colourOf(paint, '1002')).toBe(LOWEST)
  })

  it('is the no-data colour alone when nothing has a value', () => {
    expect(buildFillColor(uatInputs(new Map([['1001', undefined]]), continuousBins()))).toBe(NO_DATA)
  })
})

describe('buildFillPaint', () => {
  const LOADING = '#777777'
  const values = new Map<string, string | number | undefined>([
    ['1001', 50],
    ['1002', undefined],
  ])
  const inputs = uatInputs(values, discreteBins(values))

  it('is the loading colour while the model loads, never the no-data colour', () => {
    const paint = buildFillPaint({ status: 'loading', inputs, loadingColor: LOADING })
    expect(paint.color).toBe(LOADING)
    expect(paint.color).not.toBe(NO_DATA)
    expect(paint.opacity).toBe(LOADING_FILL_OPACITY)
    expect(LOADING_FILL_OPACITY).toBeGreaterThan(0)
    expect(LOADING_FILL_OPACITY).toBeLessThan(FILL_OPACITY)
  })

  it.each(['unavailable', 'error'] as const)('draws no fill when the model is %s, and claims no “no data”', (status) => {
    const paint = buildFillPaint({ status, inputs, loadingColor: LOADING })
    expect(paint.opacity).toBe(0)
    expect(paint.color).not.toBe(NO_DATA)
  })

  it('is the model’s colours once ready', () => {
    expect(buildFillPaint({ status: 'ready', inputs, loadingColor: LOADING })).toEqual({ color: buildFillColor(inputs), opacity: FILL_OPACITY })
  })
})

describe('shouldApplyStartView', () => {
  const view = { center: [45.9, 25] as [number, number], zoom: 7 }

  it('applies a start view the map has not shown yet, once the model is ready', () => {
    expect(shouldApplyStartView({ ready: true, userMoved: false, appliedKey: startViewKey(undefined), nextKey: startViewKey(view) })).toBe(true)
  })

  it('waits for a ready model', () => {
    expect(shouldApplyStartView({ ready: false, userMoved: false, appliedKey: startViewKey(undefined), nextKey: startViewKey(view) })).toBe(false)
  })

  it('never moves a map the reader has moved', () => {
    expect(shouldApplyStartView({ ready: true, userMoved: true, appliedKey: startViewKey(undefined), nextKey: startViewKey(view) })).toBe(false)
  })

  it('does not re-apply the view already applied, even from a new object', () => {
    expect(shouldApplyStartView({ ready: true, userMoved: false, appliedKey: startViewKey(view), nextKey: startViewKey({ center: [45.9, 25], zoom: 7 }) })).toBe(false)
  })

  it('tells a fit from a camera and one fit from another', () => {
    expect(startViewKey({ fitSiruta: ['1001'] })).not.toBe(startViewKey({ fitSiruta: ['1002'] }))
    expect(startViewKey({ fitSiruta: ['1001'] })).not.toBe(startViewKey(view))
  })
})

describe('buildRenderKeys', () => {
  it('maps members to their first group, and nothing without groups', () => {
    const active = workspace([
      { id: 'g-a', members: ['1001', '1002'] },
      { id: 'g-b', members: ['1002'] },
    ])
    expect([...buildRenderKeys(active)]).toEqual([
      ['1001', 'g-a'],
      ['1002', 'g-a'],
    ])
    expect(buildRenderKeys(undefined).size).toBe(0)
    expect(buildRenderKeys(workspace([])).size).toBe(0)
  })
})

describe('buildUatHover', () => {
  it('formats the value with its unit', () => {
    const hover = buildUatHover({ name: 'Comuna Test', value: '1500', unit: 'loc.', noDataText: 'Fără date' })
    expect(hover.title).toBe('Comuna Test')
    expect(hover.value).toContain('loc.')
    expect(hover.missing).toBe(false)
  })

  it('says the no-data text for a missing value, never 0', () => {
    const hover = buildUatHover({ name: 'Comuna Test', value: undefined, unit: 'RON', noDataText: 'Fără date' })
    expect(hover.value).toBe('Fără date')
    expect(hover.value).not.toContain('0')
    expect(hover.missing).toBe(true)
  })

  it('keeps a real zero', () => {
    const hover = buildUatHover({ name: 'Comuna Test', value: '0', unit: undefined, noDataText: 'Fără date' })
    expect(hover.value).toBe('0')
    expect(hover.missing).toBe(false)
  })
})

describe('buildGroupHover', () => {
  const base = { name: 'Zona Test', unit: 'RON', noDataText: 'Fără date' }

  it('shows the counts line when the counts are known', () => {
    const hover = buildGroupHover({ ...base, aggregate: { value: '1000', status: 'partial', membersWithValue: 4, memberCount: 5 } })
    expect(hover.title).toBe('Zona Test')
    expect(hover.missing).toBe(false)
    expect(hover.notes).toEqual(['4 of 5 members have data'])
  })

  it('has no counts line when the counts are unknown', () => {
    const hover = buildGroupHover({ ...base, aggregate: { value: '1000', status: 'complete' } })
    expect(hover.notes).toEqual([])
  })

  it('says the no-data text for a missing group value, never 0', () => {
    const hover = buildGroupHover({ ...base, aggregate: { value: undefined, status: 'empty', membersWithValue: 0, memberCount: 3 } })
    expect(hover.value).toBe('Fără date')
    expect(hover.missing).toBe(true)
    expect(hover.notes).toEqual(['0 of 3 members have data'])
  })

  it.each([
    ['source_filtered_member', 'no data for some members'],
    ['source_unavailable_member', 'no data for some members'],
    ['normalization_unavailable', 'cannot be calculated per inhabitant'],
    ['invalid_group_request', 'the group could not be calculated'],
  ] as const)('names the reason %s', (unavailableReason, text) => {
    const hover = buildGroupHover({ ...base, aggregate: { value: undefined, status: 'empty', unavailableReason } })
    expect(hover.value).toBe('Fără date')
    expect(hover.notes).toEqual([text])
  })

  it('says a not-additive group cannot be added up', () => {
    const hover = buildGroupHover({ ...base, aggregate: { value: undefined, status: 'not_additive', membersWithValue: 2, memberCount: 2 } })
    expect(hover.value).toBe('cannot be added up')
    expect(hover.missing).toBe(true)
    expect(hover.notes).toEqual(['2 of 2 members have data'])
  })

  it('says a filtered group is excluded by the map’s filters', () => {
    const hover = buildGroupHover({ ...base, aggregate: { value: '1000', status: 'complete', filtered: true } })
    expect(hover.notes).toEqual(["excluded by the map's filters"])
  })
})

describe('buildMapHover', () => {
  const active = workspace([{ id: 'g-a', members: ['1001', '1002'] }])
  const groupAggregates = new Map<string, MapViewerGroupAggregate>([['g-a', { value: '30', status: 'partial', membersWithValue: 1, memberCount: 2 }]])
  const base = { status: 'ready' as const, unitName: 'Comuna Unu', groupAggregates, activeGroupWorkspace: active, unit: undefined, noDataText: 'Fără date' }
  const readyHover = (args: Parameters<typeof buildMapHover>[0]) => {
    const content = buildMapHover(args)
    if (!content) throw new Error('expected hover content for a ready model')
    return content
  }

  it.each(['loading', 'unavailable', 'error'] as const)('shows nothing while the model is %s', (status) => {
    expect(buildMapHover({ ...base, status, siruta: '1001', valuesBySiruta: new Map(), activeSeriesDomain: 'uat' })).toBeNull()
    expect(buildMapHover({ ...base, status, siruta: '1003', valuesBySiruta: new Map(), activeSeriesDomain: undefined })).toBeNull()
  })

  it('UAT series in a group set: the UAT’s own value, then its group with the group’s value and counts', () => {
    const content = readyHover({ ...base, siruta: '1001', valuesBySiruta: new Map([['1001', '10']]), activeSeriesDomain: 'uat' })
    expect(content.main).toEqual({ title: 'Comuna Unu', value: '10', missing: false, notes: [] })
    expect(content.group).toEqual({ title: 'Group g-a', value: '30', missing: false, notes: ['1 of 2 members have data'] })
    expect(content.member).toBeUndefined()
  })

  it('UAT series in a group set: a member without a value says the no-data text, not its group’s value', () => {
    const content = readyHover({ ...base, siruta: '1002', valuesBySiruta: new Map([['1001', '10']]), activeSeriesDomain: 'uat' })
    expect(content.main.value).toBe('Fără date')
    expect(content.main.missing).toBe(true)
    expect(content.group?.value).toBe('30')
  })

  it('group series: the group, with the UAT only named, never given the group’s value as its own', () => {
    // A grouped series' group value is copied onto its members.
    const content = readyHover({ ...base, siruta: '1001', valuesBySiruta: new Map([['1001', '30'], ['1002', '30']]), activeSeriesDomain: 'group' })
    expect(content.main).toEqual({ title: 'Group g-a', value: '30', missing: false, notes: ['1 of 2 members have data'] })
    expect(content.member).toBe('Comuna Unu')
    expect(content.group).toBeUndefined()
  })

  it('a UAT outside the active set’s groups shows its own value', () => {
    const content = readyHover({ ...base, siruta: '1003', valuesBySiruta: new Map([['1003', '5']]), activeSeriesDomain: 'uat' })
    expect(content.main).toEqual({ title: 'Comuna Unu', value: '5', missing: false, notes: [] })
    expect(content.group).toBeUndefined()
  })

  it('without a group set, the UAT’s own value', () => {
    const content = readyHover({ ...base, activeGroupWorkspace: undefined, siruta: '1001', valuesBySiruta: new Map([['1001', '10']]), activeSeriesDomain: 'uat' })
    expect(content).toEqual({ main: { title: 'Comuna Unu', value: '10', missing: false, notes: [] } })
  })
})

const square = (west: number, south: number, size: number): Geometry => ({
  type: 'Polygon',
  coordinates: [
    [
      [west, south],
      [west + size, south],
      [west + size, south + size],
      [west, south + size],
      [west, south],
    ],
  ],
})

describe('labelPointOf', () => {
  it('takes the centre of the largest polygon', () => {
    const point = labelPointOf({ type: 'MultiPolygon', coordinates: [(square(0, 0, 1) as { coordinates: number[][][] }).coordinates, (square(10, 10, 4) as { coordinates: number[][][] }).coordinates] })
    expect(point?.[0]).toBeCloseTo(12, 6)
    expect(point?.[1]).toBeCloseTo(12, 6)
  })

  it('has no point for a line', () => {
    expect(labelPointOf({ type: 'LineString', coordinates: [[0, 0], [1, 1]] })).toBeNull()
  })
})

describe('countyLabelPoints', () => {
  it('names each county at its centre, in capitals, with its code', () => {
    const counties = {
      type: 'FeatureCollection' as const,
      features: [{ type: 'Feature' as const, geometry: square(20, 44, 2), properties: { name: 'Argeș', mnemonic: 'AG' } }],
    }
    const points = countyLabelPoints(counties)
    expect(points.features).toHaveLength(1)
    expect(points.features[0]?.properties).toEqual({ name: 'ARGEȘ', code: 'AG' })
    expect(points.features[0]?.geometry.coordinates[0]).toBeCloseTo(21, 6)
  })
})

describe('boundsOfCodes', () => {
  const features: Feature<Geometry, { natcode: string }>[] = [
    { type: 'Feature', geometry: square(20, 44, 1), properties: { natcode: '1001' } },
    { type: 'Feature', geometry: square(25, 46, 1), properties: { natcode: '1002' } },
  ]

  it('holds every named shape', () => {
    expect(boundsOfCodes(features, ['1001', '1002'])).toEqual([
      [20, 44],
      [26, 47],
    ])
  })

  it('is null when no named shape is known', () => {
    expect(boundsOfCodes(features, ['9999'])).toBeNull()
  })
})

describe('resolveStartCamera', () => {
  const features: Feature<Geometry, { natcode: string }>[] = [{ type: 'Feature', geometry: square(20, 44, 1), properties: { natcode: '1001' } }]

  it('takes a saved centre as [lat, lng] and hands MapLibre [lng, lat]', () => {
    expect(resolveStartCamera({ center: [45.9, 25.0], zoom: 7.3 }, features)).toEqual({ kind: 'camera', center: [25.0, 45.9], zoom: 7.3 })
  })

  it('fits the named UATs', () => {
    expect(resolveStartCamera({ fitSiruta: ['1001'] }, features)).toEqual({
      kind: 'bounds',
      bounds: [
        [20, 44],
        [21, 45],
      ],
    })
  })

  it('fits Romania by default and when no named UAT is known', () => {
    expect(resolveStartCamera(undefined, features)).toEqual({ kind: 'bounds', bounds: ROMANIA_BOUNDS })
    expect(resolveStartCamera({ fitSiruta: ['9999'] }, features)).toEqual({ kind: 'bounds', bounds: ROMANIA_BOUNDS })
  })
})
