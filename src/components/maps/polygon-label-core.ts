import type { Feature, Geometry } from 'geojson';
import type { HeatmapCountyDataPoint, HeatmapUATDataPoint } from '@/schemas/heatmap';
import { formatValueWithUnit } from '@/lib/utils';

/**
 * The label helpers the MapLibre map shares with the Leaflet ones in
 * `polygonLabels.ts`. This module imports no Leaflet: `InteractiveMap` and its
 * label sources import from here, so the MapLibre chunk does not carry
 * Leaflet (46 KB zstd) for two constants and three pure functions.
 */

export type LabelMode = 'legacy-heatmap' | 'active-series';

export interface ActiveMapRenderUnit {
  id: string;
  label: string;
  memberSirutaCodes: string[];
  value?: string | number;
  unit?: string;
}

// Legacy thresholds used by /map.
export const ZOOM_THRESHOLDS = {
  UAT_NAME_MIN: 9,
  UAT_AMOUNT_MIN: 11,
  COUNTY_AMOUNT_MIN: 0,
} as const;

// Advanced map analytics thresholds used by /maps/editor and /maps/public.
export const ADVANCED_ZOOM_THRESHOLDS = {
  UAT_NAME_MIN: 8,
  UAT_AMOUNT_MIN: 9.5,
} as const;

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * "Short name" for map labels intentionally uses only the normal UAT name.
 */
export function normalizeUatLabelName(rawName: unknown): string {
  if (typeof rawName !== 'string') {
    return '';
  }

  return normalizeWhitespace(rawName);
}

/**
 * Where a polygon's label stands, as [lat, lng]: the mean of its outline, or, where the outline bends around that
 * point and leaves it in a neighbour, the middle of the polygon's widest stretch at the same latitude.
 */
export function calculatePolygonLabelPoint(rings: number[][][]): [number, number] | null {
  const outline = (rings[0] ?? []).filter(([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat));
  if (outline.length === 0) {
    return null;
  }

  const lat = outline.reduce((sum, point) => sum + point[1], 0) / outline.length;
  const lng = outline.reduce((sum, point) => sum + point[0], 0) / outline.length;

  // Where the borders cross that latitude, west to east: every odd stretch between two of them is inside.
  const crossings: number[] = [];
  for (const ring of rings) {
    ring.forEach(([lng1, lat1], index) => {
      const [lng2, lat2] = ring[(index + 1) % ring.length];
      if (lat1 > lat !== lat2 > lat) {
        crossings.push(lng1 + ((lat - lat1) * (lng2 - lng1)) / (lat2 - lat1));
      }
    });
  }
  crossings.sort((left, right) => left - right);

  let widest: { west: number; east: number } | undefined;
  for (let index = 0; index + 1 < crossings.length; index += 2) {
    const west = crossings[index];
    const east = crossings[index + 1];
    if (west <= lng && lng <= east) {
      return [lat, lng];
    }
    if (!widest || east - west > widest.east - widest.west) {
      widest = { west, east };
    }
  }

  return [lat, widest ? (widest.west + widest.east) / 2 : lng];
}

/**
 * Format amount for legacy labels.
 */
export function formatAmount(amount: number, unit: string): string {
  return formatValueWithUnit(amount, unit, 'compact');
}

/**
 * Get heatmap data for a feature.
 */
export function getFeatureHeatmapData(
  feature: Feature<Geometry, Record<string, unknown>>,
  heatmapDataMap: Map<string | number, HeatmapUATDataPoint | HeatmapCountyDataPoint>
): HeatmapUATDataPoint | HeatmapCountyDataPoint | undefined {
  const properties = feature.properties;
  if (!properties) {
    return undefined;
  }

  const candidates = [
    properties.natcode,
    properties.mnemonic,
    properties.siruta_code,
    properties.uat_code,
  ].filter(Boolean) as Array<string | number>;

  for (const key of candidates) {
    const found = heatmapDataMap.get(key);
    if (found) {
      return found;
    }
  }

  return undefined;
}
