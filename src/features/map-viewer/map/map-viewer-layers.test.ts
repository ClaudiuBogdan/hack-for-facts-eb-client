import { describe, expect, it, vi } from 'vitest'
import type { Feature, Geometry } from 'geojson'
import { classifySeriesValues } from '@/lib/map-bins/bins'
import {
  AdvancedMapAnalyticsBinsPresetSchema,
  AdvancedMapAnalyticsUrlStateSchema,
  type AdvancedMapAnalyticsBinsPreset,
  type MapGroupWorkspace,
} from '@/schemas/advanced-map-analytics'
import type { MapViewerBins, MapViewerGroupAggregate } from '../model/map-viewer-model'
import {
  boundsOfCodes,
  createGroupCentres,
  createLabelWriter,
  viewportOfCamera,
  buildFillColor,
  buildFillPaint,
  buildGroupHover,
  FILL_OPACITY,
  LOADING_FILL_OPACITY,
  shouldApplyStartView,
  startViewKey,
  buildGroupFocusFilter,
  buildGroupOutlineFilter,
  buildLegendScale,
  buildMapHover,
  buildRenderKeys,
  buildUatHover,
  countyLabelPoints,
  groupLabelOf,
  groupLabelPoints,
  labelPointOf,
  layerVisibility,
  savedMapLayers,
  overlayInsertBefore,
  mapFrameSize,
  resolveClickTarget,
  resolveStartCamera,
  readUatValue,
  selectionScopeKey,
  seriesLineage,
  shouldDropSelection,
  showsTooltipOnClick,
  warningText,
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

  it('shows a value the value filters remove, with the excluded text', () => {
    const hover = buildUatHover({ name: 'Comuna Test', value: '30', unit: undefined, noDataText: 'Fără date', excluded: true })
    expect(hover).toEqual({ title: 'Comuna Test', value: '30', missing: false, notes: ["excluded by the map's filters"] })
  })
})

describe('readUatValue', () => {
  it('reads the value before value filters, and says when the filters remove it', () => {
    const valuesBySiruta = new Map([['1001', '10']])
    const unfilteredValuesBySiruta = new Map([['1001', '10'], ['1002', '30']])
    expect(readUatValue({ siruta: '1001', valuesBySiruta, unfilteredValuesBySiruta })).toEqual({ value: '10', excluded: false })
    expect(readUatValue({ siruta: '1002', valuesBySiruta, unfilteredValuesBySiruta })).toEqual({ value: '30', excluded: true })
    expect(readUatValue({ siruta: '1003', valuesBySiruta, unfilteredValuesBySiruta })).toEqual({ value: undefined, excluded: false })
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
  const base = { status: 'ready' as const, unitName: 'Comuna Unu', groupAggregates, activeGroupWorkspace: active, unit: undefined, noDataText: 'Fără date', hasActiveSeries: true }
  type HoverArgs = Parameters<typeof buildMapHover>[0]
  // Without value filters, the map's values are the unfiltered ones.
  const readyHover = (args: Omit<HoverArgs, 'unfilteredValuesBySiruta'> & Partial<Pick<HoverArgs, 'unfilteredValuesBySiruta'>>) => {
    const content = buildMapHover({ unfilteredValuesBySiruta: args.valuesBySiruta, ...args })
    if (!content) throw new Error('expected hover content for a ready model')
    return content
  }

  it('names the unit with no value line when the map has no active series (Astra 11)', () => {
    const none = buildMapHover({ ...base, siruta: '1001', valuesBySiruta: new Map(), unfilteredValuesBySiruta: new Map(), activeSeriesDomain: undefined, hasActiveSeries: false })
    expect(none).toEqual({ main: { title: 'Comuna Unu', value: '', missing: false, notes: [] } })
  })

  it.each(['loading', 'unavailable', 'error'] as const)('shows nothing while the model is %s', (status) => {
    expect(buildMapHover({ ...base, status, siruta: '1001', valuesBySiruta: new Map(), unfilteredValuesBySiruta: new Map([['1001', '10']]), activeSeriesDomain: 'uat' })).toBeNull()
    expect(buildMapHover({ ...base, status, siruta: '1003', valuesBySiruta: new Map(), unfilteredValuesBySiruta: new Map(), activeSeriesDomain: undefined })).toBeNull()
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

  it('UAT series: a UAT the value filters remove shows its value with the excluded text, not “no data”', () => {
    const content = readyHover({ ...base, siruta: '1002', valuesBySiruta: new Map([['1001', '10']]), unfilteredValuesBySiruta: new Map([['1001', '10'], ['1002', '20']]), activeSeriesDomain: 'uat' })
    expect(content.main).toEqual({ title: 'Comuna Unu', value: '20', missing: false, notes: ["excluded by the map's filters"] })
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

describe('hover labels (Astra 13)', () => {
  const features: Feature<Geometry, { natcode: string }>[] = [
    { type: 'Feature', geometry: square(20, 44, 1), properties: { natcode: '1001' } },
    { type: 'Feature', geometry: square(25, 46, 1), properties: { natcode: '1002' } },
  ]
  const set = workspace([{ id: 'g-a', members: ['1001', '1002'] }])

  it("works out a group's label point once, however many of its members the pointer crosses", () => {
    const shapes = [...features]
    const centreOf = createGroupCentres(shapes, set)
    const first = centreOf('g-a')
    expect(first).toEqual([23, 45.5])
    // A shape added after the first ask is not read again: the point is kept for the group.
    shapes.push({ type: 'Feature', geometry: square(40, 40, 1), properties: { natcode: '1001' } })
    expect(centreOf('g-a')).toBe(first)
    expect(centreOf('g-unknown')).toBeNull()
  })

  it('makes no second setData for the same group under two hovered members', () => {
    const setData = vi.fn()
    const write = createLabelWriter(setData)
    const centreOf = createGroupCentres(features, set)
    const build = () => ({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: centreOf('g-a') }, properties: { name: 'Zona A' } }] })
    // The hover moves from member 1001 to member 1002: its target, the group, is the same.
    write('group:g-a|', build)
    write('group:g-a|', build)
    expect(setData).toHaveBeenCalledTimes(1)
    write('uat:1001|', build)
    write('|', build)
    expect(setData).toHaveBeenCalledTimes(3)
    // New shapes: the same targets are written again.
    write('|', build, [features])
    expect(setData).toHaveBeenCalledTimes(4)
  })
})

describe('viewportOfCamera (Astra 8)', () => {
  it("turns MapLibre's lng, lat into the address's [lat, lng]", () => {
    expect(viewportOfCamera({ lng: 21.2272, lat: 45.7489 }, 8.5)).toEqual({ center: [45.7489, 21.2272], zoom: 8.5 })
  })
})

describe('groupLabelPoints', () => {
  const features: Feature<Geometry, { natcode: string }>[] = [
    { type: 'Feature', geometry: square(20, 44, 1), properties: { natcode: '1001' } },
    { type: 'Feature', geometry: square(22, 45, 1), properties: { natcode: '1002' } },
    { type: 'Feature', geometry: square(25, 46, 1), properties: { natcode: '1003' } },
  ]

  it('names each group of the active set at the top centre of its members, above its outline', () => {
    const points = groupLabelPoints({ workspace: workspace([{ id: 'g-a', members: ['1001', '1002'] }, { id: 'g-b', members: ['1003'] }]), features })
    expect(points.features.map((point) => [point.properties.name, point.properties.code, point.geometry.coordinates])).toEqual([
      ['Group g-a', 'g-a', [21.5, 46]],
      ['Group g-b', 'g-b', [25.5, 47]],
    ])
  })

  it('leaves out a group with no known shape, and is empty without a group set', () => {
    expect(groupLabelPoints({ workspace: workspace([{ id: 'g-x', members: ['9999'] }]), features }).features).toEqual([])
    expect(groupLabelPoints({ workspace: undefined, features }).features).toEqual([])
  })
})

describe('showsTooltipOnClick', () => {
  it('shows a mouse click nothing new: the hover already shows it', () => {
    expect(showsTooltipOnClick({ pointerType: 'mouse', tapTooltip: true })).toBe(false)
  })

  it('shows a tap the tooltip only where no details open for it (the embed)', () => {
    expect(showsTooltipOnClick({ pointerType: 'touch', tapTooltip: true })).toBe(true)
    expect(showsTooltipOnClick({ pointerType: 'touch', tapTooltip: false })).toBe(false)
    expect(showsTooltipOnClick({ pointerType: 'pen', tapTooltip: false })).toBe(false)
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

describe('buildGroupFocusFilter', () => {
  it('keeps only the active set’s group ids', () => {
    const active = workspace([{ id: 'g-a', members: ['1001'] }])
    expect(buildGroupFocusFilter(['g-a', 'g-other'], active)).toEqual(['in', ['get', 'groupId'], ['literal', ['g-a']]])
  })

  it('matches nothing without an active set', () => {
    expect(buildGroupFocusFilter(['g-a'], undefined)).toEqual(['in', ['get', 'groupId'], ['literal', []]])
  })
})

describe('groupLabelOf', () => {
  it('takes the trimmed label, else the id', () => {
    expect(groupLabelOf({ id: 'g-a', label: '  Zona Nord ' })).toBe('Zona Nord')
    expect(groupLabelOf({ id: 'g-a', label: '   ' })).toBe('g-a')
    expect(groupLabelOf({ id: 'g-a' })).toBe('g-a')
  })
})

describe('resolveClickTarget', () => {
  const renderKeys = buildRenderKeys(workspace([{ id: 'g-a', members: ['1001', '1002'] }]))

  it('UAT series: a click on a UAT inside a group selects the UAT', () => {
    expect(resolveClickTarget({ siruta: '1001', renderKeys, activeSeriesDomain: 'uat' })).toEqual({ kind: 'uat', siruta: '1001' })
  })

  it('group series, or no known domain: a click inside a group selects the group', () => {
    expect(resolveClickTarget({ siruta: '1001', renderKeys, activeSeriesDomain: 'group' })).toEqual({ kind: 'group', groupId: 'g-a' })
    expect(resolveClickTarget({ siruta: '1001', renderKeys, activeSeriesDomain: undefined })).toEqual({ kind: 'group', groupId: 'g-a' })
  })

  it('a UAT outside the groups is selected itself', () => {
    expect(resolveClickTarget({ siruta: '1003', renderKeys, activeSeriesDomain: 'group' })).toEqual({ kind: 'uat', siruta: '1003' })
  })
})

describe('selectionScopeKey', () => {
  const scope = { activeGroupWorkspace: workspace([{ id: 'g-a', members: ['1001'] }], 'ws-a'), mapViewType: 'UAT' as const, activeSeriesId: 's-1', status: 'ready' as const }

  it('changes with the group set, the view type and the series, not with the status', () => {
    const key = selectionScopeKey(scope)
    expect(selectionScopeKey({ ...scope })).toBe(key)
    expect(selectionScopeKey({ ...scope, activeGroupWorkspace: workspace([{ id: 'g-a', members: ['1001'] }], 'ws-b') })).not.toBe(key)
    expect(selectionScopeKey({ ...scope, activeGroupWorkspace: undefined })).not.toBe(key)
    expect(selectionScopeKey({ ...scope, mapViewType: 'County' })).not.toBe(key)
    expect(selectionScopeKey({ ...scope, activeSeriesId: 's-2' })).not.toBe(key)
    // A whole model is passed in practice: its status is there, and ignored.
    const loading = { ...scope, status: 'loading' as const }
    expect(selectionScopeKey(loading)).toBe(key)
  })
})

describe('mapFrameSize', () => {
  it('keeps a fixed height by default (the embed)', () => {
    expect(mapFrameSize({ height: 480 })).toEqual({ className: '', style: { height: 480 } })
  })

  it('makes the height follow the width when asked: three quarters of it, at least 280 px, at most the height', () => {
    const size = mapFrameSize({ height: 520, fitWidth: true })
    expect(size.className.split(' ')).toEqual(expect.arrayContaining(['aspect-4/3', 'min-h-70']))
    // No fixed height: the server renders the same frame, and the width decides it, up to 520 on a desktop.
    expect(size.style).toEqual({ maxHeight: 520 })
  })

  it('fills its parent when asked (the full-bleed page, whose box has the height)', () => {
    expect(mapFrameSize({ height: 520, fill: true })).toEqual({ className: 'h-full', style: {} })
  })
})

describe('shouldDropSelection', () => {
  it('drops it when the scope changes, whatever the status', () => {
    expect(shouldDropSelection({ previous: { key: 'a', ready: false }, next: { key: 'b', ready: false } })).toBe(true)
    expect(shouldDropSelection({ previous: { key: 'a', ready: true }, next: { key: 'b', ready: true } })).toBe(true)
  })

  it('drops it when a ready model goes back to loading', () => {
    expect(shouldDropSelection({ previous: { key: 'a', ready: true }, next: { key: 'a', ready: false } })).toBe(true)
  })

  it('keeps it when the values first arrive, or nothing changes', () => {
    expect(shouldDropSelection({ previous: { key: 'a', ready: false }, next: { key: 'a', ready: true } })).toBe(false)
    expect(shouldDropSelection({ previous: { key: 'a', ready: true }, next: { key: 'a', ready: true } })).toBe(false)
  })
})

describe('buildLegendScale', () => {
  it('discrete bins: the classes, without the no-data entry', () => {
    const values = new Map<string, string | number | undefined>([['1001', 50], ['1002', 150]])
    const scale = buildLegendScale(uatInputs(values, discreteBins(values)))
    expect(scale).toEqual({
      kind: 'classes',
      classes: [
        { id: 'low', label: expect.stringContaining('low'), color: LOWEST },
        { id: 'high', label: expect.stringContaining('high'), color: HIGHEST },
      ],
    })
  })

  it('a continuous preset: its gradient over the range the map colours by', () => {
    const values = new Map<string, string | number | undefined>([['1001', 10], ['1002', 30], ['1003', undefined]])
    expect(buildLegendScale(uatInputs(values, continuousBins()))).toEqual({ kind: 'gradient', min: '10', max: '30', dataRange: { min: '10', max: '30' }, colors: ['#000000', '#ffffff'] })
  })

  it('no preset: the heatmap scale over the group values when the set has groups', () => {
    const active = workspace([{ id: 'g-a', members: ['1001'] }, { id: 'g-b', members: ['1002'] }])
    const scale = buildLegendScale({
      valuesBySiruta: new Map([['1001', 1], ['1002', 2]]),
      groupAggregates: new Map<string, MapViewerGroupAggregate>([
        ['g-a', { value: '100', status: 'complete' }],
        ['g-b', { value: '200', status: 'complete' }],
      ]),
      activeGroupWorkspace: active,
      bins: noPresetBins(),
    })
    expect(scale.kind).toBe('gradient')
    if (scale.kind !== 'gradient') return
    expect([scale.min, scale.max]).toEqual(['100', '200'])
    expect(scale.colors.length).toBeGreaterThan(2)
  })

  it('no value at all: no scale', () => {
    expect(buildLegendScale(uatInputs(new Map([['1001', undefined]]), noPresetBins()))).toEqual({ kind: 'none' })
  })
})

describe('seriesLineage', () => {
  const series = AdvancedMapAnalyticsUrlStateSchema.parse({
    series: [
      { type: 'map-grouped-value-series', id: 'grouped', sourceSeriesId: 'base', groupWorkspaceId: 'ws' },
      { type: 'uploaded-map-dataset', id: 'base', datasetPublicId: '00000000-0000-4000-8000-000000000000' },
      { type: 'aggregated-series-calculation', id: 'calc', calculation: { op: 'divide', args: ['grouped', { op: 'sum', args: ['base', 2, 'calc'] }] } },
    ],
  }).series

  it('walks grouped sources and calculation operands, each series once, the active one first', () => {
    expect(seriesLineage('calc', series).map((entry) => entry.id)).toEqual(['calc', 'grouped', 'base'])
  })

  it('is empty for a series the map does not hold', () => {
    expect(seriesLineage('gone', series)).toEqual([])
    expect(seriesLineage(undefined, series)).toEqual([])
  })
})

describe('warningText', () => {
  it('reads a known code in the site’s words, not the library’s message', () => {
    expect(warningText({ type: 'divide_by_zero', message: 'Division by zero in calc-1' })).toBe('Some values divide by zero and are left out.')
    expect(warningText({ type: 'value_filter_no_matches', message: 'Value filters excluded all UAT rows.' })).toBe("The map's filters leave out every UAT.")
  })

  it('keeps an unknown code’s message as it came', () => {
    expect(warningText({ type: 'a_new_server_code', message: 'Ceva nou de la server.' })).toBe('Ceva nou de la server.')
  })

  it('drops what only the editor needs', () => {
    expect(warningText({ type: 'url_budget', message: 'Draft state is large (9000 characters).' })).toBeNull()
  })
})

describe('savedMapLayers (Astra 9)', () => {
  const visibilityOf = (saved: ReturnType<typeof savedMapLayers>) => ({
    countyLine: saved.countyLine,
    ...Object.fromEntries(saved.overlays.map((overlay) => [overlay.layer.id, overlay.visibility])),
  })

  it('keeps the defaults when the map saved no settings: county boundaries on, roads and population grid off', () => {
    expect(visibilityOf(savedMapLayers(undefined))).toEqual({ countyLine: 'visible', 'roads-line': 'none', 'population-grid-fill': 'none' })
  })

  it('follows the saved settings, each on its own', () => {
    expect(visibilityOf(savedMapLayers({ countyBoundaries: false, roads: true, populationGrid: false }))).toEqual({
      countyLine: 'none',
      'roads-line': 'visible',
      'population-grid-fill': 'none',
    })
    expect(visibilityOf(savedMapLayers({ countyBoundaries: true, roads: false, populationGrid: true }))).toEqual({
      countyLine: 'visible',
      'roads-line': 'none',
      'population-grid-fill': 'visible',
    })
  })

  it("draws them from the editor's files and styles, under the units' outlines, the grid under the roads", () => {
    const [grid, roads] = savedMapLayers({ countyBoundaries: true, roads: true, populationGrid: true }).overlays
    expect(roads?.source).toEqual({ type: 'vector', url: 'pmtiles://https://s3.devostack.com/transparenta-eu-assets/maps/romania-main-roads.pmtiles' })
    expect(roads?.layer).toMatchObject({ type: 'line', 'source-layer': 'roads', source: 'roads' })
    expect(grid?.layer).toMatchObject({ type: 'fill', 'source-layer': 'ro_pop_grid', minzoom: 6, maxzoom: 11 })
    expect([grid?.beforeId, roads?.beforeId]).toEqual(['unit-line', 'unit-line'])
  })
  it('inserts the grid under roads the map already draws (a refreshed snapshot that turns the grid on, Astra r2 6)', () => {
    const { overlays } = savedMapLayers({ countyBoundaries: true, roads: true, populationGrid: true })
    const drawn = (ids: string[]) => (id: string) => ids.includes(id)
    // Roads drawn earlier: the grid goes under them.
    expect(overlayInsertBefore(overlays, 0, drawn(['unit-line', 'roads-line']))).toBe('roads-line')
    // Both new, added in the list's order: the grid under the outlines, then the roads above it, under the outlines.
    expect(overlayInsertBefore(overlays, 0, drawn(['unit-line']))).toBe('unit-line')
    expect(overlayInsertBefore(overlays, 1, drawn(['unit-line', 'population-grid-fill']))).toBe('unit-line')
    // No outlines layer (not built yet): on top.
    expect(overlayInsertBefore(overlays, 1, drawn([]))).toBeUndefined()
  })
})

describe('layerVisibility', () => {
  it('shows every switchable layer by default', () => {
    expect(layerVisibility({ outlines: true, labels: true }).every(([, visibility]) => visibility === 'visible')).toBe(true)
  })

  it('hides the group outlines and their halo, or the county and group names, each on its own', () => {
    expect(Object.fromEntries(layerVisibility({ outlines: false, labels: true }))).toEqual({
      'group-halo': 'none',
      'group-outline': 'none',
      'county-labels': 'visible',
      'group-labels': 'visible',
      'uat-labels': 'visible',
    })
    expect(Object.fromEntries(layerVisibility({ outlines: true, labels: false }))).toEqual({
      'group-halo': 'visible',
      'group-outline': 'visible',
      'county-labels': 'none',
      'group-labels': 'none',
      'uat-labels': 'none',
    })
  })
})
