import { describe, expect, it } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import { detailDataset } from '../test/detail-fixtures'
import type { EffectiveScope } from './dataset-selection'
import { buildDetailMapState, detailMapOptions } from './detail-map-link'

/**
 * The dataset page's selection as a map in the map editor: every town (or county) of the same cell, at the latest
 * period INS published — or no map at all.
 */

function scope(overrides: Partial<EffectiveScope> = {}): EffectiveScope {
  return {
    territory: null,
    territoryMode: 'national-default',
    territoryDefaulted: true,
    classifications: new Map([
      ['D0', '931'],
      ['D1', '107'],
    ]),
    defaultedTypes: new Set(['D0']),
    unitCode: '9685',
    unitDefaulted: true,
    periodicity: 'ANNUAL',
    ...overrides,
  }
}

const base = {
  dataset: detailDataset(),
  title: 'Populația după domiciliu',
  unitWord: 'persoane',
  scope: scope(),
  periodicity: 'ANNUAL' as const,
  complete: true,
}

describe('the dataset page’s selection as a map', () => {
  it('maps every town of the same cell: the non-geographic pins, the unit and the cadence, never the page’s place', () => {
    expect(detailMapOptions(base)).toEqual({
      datasetCode: 'POP107D',
      title: 'Populația după domiciliu',
      unit: 'persoane',
      unitCode: '9685',
      periodicity: 'ANNUAL',
      // D0 is the geography axis: pinned, the map would show one area.
      classificationSelections: { D1: ['107'] },
      mapViewType: 'UAT',
    })
  })

  it('maps counties when INS publishes the set by county only: the county map reads county codes, not SIRUTA', () => {
    // Every county-only set on the dev API (350 on 4 Dec) has no SIRUTA codes.
    const dataset = detailDataset({ has_uat_data: false, has_county_data: true, has_siruta: false })
    expect(detailMapOptions({ ...base, dataset })?.mapViewType).toBe('County')
  })

  it('maps counties when the town rows carry no SIRUTA code the town map could place', () => {
    const dataset = detailDataset({ has_uat_data: true, has_county_data: true, has_siruta: false })
    expect(detailMapOptions({ ...base, dataset })?.mapViewType).toBe('County')
  })

  it.each([
    ['a national set', detailDataset({ has_uat_data: false, has_county_data: false })],
    ['a town set without SIRUTA codes and no county rows', detailDataset({ has_uat_data: true, has_county_data: false, has_siruta: false })],
    ['a catalogue-only set', detailDataset({ data_status: 'CATALOG_ONLY' })],
    ['a set with no geography axis', detailDataset({ dimensions: detailDataset().dimensions.filter((d) => d.type !== 'TERRITORIAL') })],
  ])('offers no map for %s', (_name, dataset) => {
    expect(detailMapOptions({ ...base, dataset })).toBeNull()
  })

  it('offers no map until the selection is complete, the unit known and the cadence one the map reads', () => {
    expect(detailMapOptions({ ...base, complete: false })).toBeNull()
    expect(detailMapOptions({ ...base, scope: scope({ unitCode: null }) })).toBeNull()
    expect(detailMapOptions({ ...base, periodicity: 'DAILY' as never })).toBeNull()
  })

  it('offers no map for a pin the map cannot read, rather than a map of other data', () => {
    const classifications = new Map([['DIM1', '107']])
    expect(detailMapOptions({ ...base, scope: scope({ classifications }) })).toBeNull()
  })

  it('builds a map the editor accepts, on its map view, at the latest period', () => {
    const options = detailMapOptions(base)
    if (!options) throw new Error('expected options')
    const state = buildDetailMapState(options)
    expect(AdvancedMapAnalyticsUrlStateSchema.safeParse(state).success).toBe(true)
    expect(state).toMatchObject({ mapName: 'Populația după domiciliu', activeView: 'map', mapViewType: 'UAT' })
    expect(state.series).toHaveLength(1)
    const [series] = state.series
    expect(state.activeSeriesId).toBe(series.id)
    expect(series).toMatchObject({
      type: 'ins-series',
      label: 'Populația după domiciliu',
      unit: 'persoane',
      datasetCode: 'POP107D',
      unitCodes: ['9685'],
      periodicity: 'ANNUAL',
      classificationSelections: { D1: ['107'] },
    })
    // No period: the editor reads it as „latest available", for each place.
    expect(series).not.toHaveProperty('period')
    expect(series).not.toHaveProperty('territoryCodes', expect.arrayContaining([expect.anything()]))
  })
})
