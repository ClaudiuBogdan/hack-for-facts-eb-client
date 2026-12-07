import type { ExpressionSpecification, FillLayerSpecification, LineLayerSpecification, VectorSourceSpecification } from 'maplibre-gl'

/**
 * The maps' optional overlays a saved map can turn on (`mapLayers`): the main roads and the population grid, from the
 * project's PMTiles. One source of truth for the editor's map (`InteractiveMap`) and the public viewer: the same files,
 * the same styles. Only types are imported here: the PMTiles reader is loaded by whoever draws an overlay, when one is
 * on.
 */

export const ROMANIA_ROADS_PMTILES_URL = 'https://s3.devostack.com/transparenta-eu-assets/maps/romania-main-roads.pmtiles'
export const ROMANIA_POPULATION_GRID_PMTILES_URL = 'https://s3.devostack.com/transparenta-eu-assets/maps/ro-pop-grid-eurostat-census-2021-v2.2-z6-z10.pmtiles'
export const POPULATION_GRID_SOURCE_LAYER = 'ro_pop_grid'
export const POPULATION_GRID_VALUE_FIELD = 'TOT_P_2021'

export function roadsSource(): VectorSourceSpecification {
  return { type: 'vector', url: `pmtiles://${ROMANIA_ROADS_PMTILES_URL}` }
}

export function populationGridSource(): VectorSourceSpecification {
  return { type: 'vector', url: `pmtiles://${ROMANIA_POPULATION_GRID_PMTILES_URL}` }
}

export function roadsLayer({ id, source }: { readonly id: string; readonly source: string }): LineLayerSpecification {
  return {
    id,
    type: 'line',
    source,
    'source-layer': 'roads',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ['match', ['get', 'highway'], ['motorway', 'trunk'], '#f97316', ['primary', 'secondary'], '#f59e0b', '#9ca3af'],
      'line-opacity': 0.68,
      'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.35, 8, 0.8, 11, 1.8, 14, 4],
    },
  }
}

export function populationGridFillPaint(): FillLayerSpecification['paint'] {
  const populationValue: ExpressionSpecification = ['coalesce', ['to-number', ['get', POPULATION_GRID_VALUE_FIELD]], 0]
  return {
    'fill-color': [
      'interpolate',
      ['linear'],
      populationValue,
      0,
      'rgba(255,255,255,0)',
      25,
      '#fff7ed',
      100,
      '#fed7aa',
      500,
      '#fb923c',
      1500,
      '#ef4444',
      5000,
      '#991b1b',
      15000,
      '#450a0a',
    ],
    'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.2, 8, 0.36, 10, 0.52],
    'fill-outline-color': 'rgba(120, 53, 15, 0.16)',
  }
}

export function populationGridLayer({ id, source }: { readonly id: string; readonly source: string }): FillLayerSpecification {
  return { id, type: 'fill', source, 'source-layer': POPULATION_GRID_SOURCE_LAYER, minzoom: 6, maxzoom: 11, paint: populationGridFillPaint() }
}
