/**
 * How a viewer is shown: the embed URL's parameters and the component's props. The URL keys are a permanent public
 * contract (embed links must not break): `view`, `table`, `series`, `seriesSwitch`, `legend`, `title`,
 * `description`, `height`, `lang`.
 */
export interface MapViewerOptions {
  readonly view: 'map' | 'table';
  /** Readers may switch to the table. */
  readonly table: boolean;
  /** Readers may switch series (the picker still needs more than one series). */
  readonly seriesSwitch: boolean;
  /** The series shown first; the map's active series when absent or not in the map's view. */
  readonly seriesId?: string;
  readonly legend: boolean;
  readonly title: boolean;
  readonly description: boolean;
  /** Embed height in CSS pixels. */
  readonly height: number;
  readonly lang: 'ro' | 'en';
}

export const MAP_VIEWER_HEIGHT = { min: 320, max: 900, default: 480 } as const;

export const DEFAULT_MAP_VIEWER_OPTIONS: MapViewerOptions = {
  view: 'map',
  table: true,
  seriesSwitch: true,
  seriesId: undefined,
  legend: true,
  title: true,
  description: true,
  height: MAP_VIEWER_HEIGHT.default,
  lang: 'ro',
};

// The router parses `?table=false` to a boolean and `?legend=0` to a number; a hand-written URL may carry either text.
function readSwitch(value: unknown, fallback: boolean): boolean {
  if (value === true || value === 1 || value === 'true' || value === '1') return true;
  if (value === false || value === 0 || value === 'false' || value === '0') return false;
  return fallback;
}

function readHeight(value: unknown): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return MAP_VIEWER_HEIGHT.default;
  return Math.min(MAP_VIEWER_HEIGHT.max, Math.max(MAP_VIEWER_HEIGHT.min, Math.round(parsed)));
}

// A numeric-looking series id arrives as a number after the router's search parsing.
function readSeriesId(value: unknown): string | undefined {
  const text = typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  return text.length > 0 ? text : undefined;
}

/** Never throws: an unknown key is ignored, and a bad value falls back to its default. */
export function parseMapViewerOptions(search: Readonly<Record<string, unknown>>): MapViewerOptions {
  const defaults = DEFAULT_MAP_VIEWER_OPTIONS;
  return {
    view: search.view === 'table' ? 'table' : 'map',
    table: readSwitch(search.table, defaults.table),
    seriesSwitch: readSwitch(search.seriesSwitch, defaults.seriesSwitch),
    seriesId: readSeriesId(search.series),
    legend: readSwitch(search.legend, defaults.legend),
    title: readSwitch(search.title, defaults.title),
    description: readSwitch(search.description, defaults.description),
    height: readHeight(search.height),
    lang: search.lang === 'en' ? 'en' : 'ro',
  };
}
