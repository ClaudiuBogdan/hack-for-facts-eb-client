import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_VIEWER_OPTIONS, parseMapViewerOptions } from './map-viewer-options';

describe('parseMapViewerOptions', () => {
  it('gives the defaults for an empty search', () => {
    expect(parseMapViewerOptions({})).toEqual({
      view: 'map',
      table: true,
      seriesSwitch: true,
      seriesId: undefined,
      legend: true,
      title: true,
      description: true,
      height: 480,
      lang: 'ro',
    });
    expect(DEFAULT_MAP_VIEWER_OPTIONS).toEqual(parseMapViewerOptions({}));
  });

  it('ignores unknown keys', () => {
    const options = parseMapViewerOptions({ foo: 'bar', theme: 'dark', view: 'table' });
    expect(Object.keys(options).sort()).toEqual(
      ['description', 'height', 'lang', 'legend', 'seriesId', 'seriesSwitch', 'table', 'title', 'view'],
    );
    expect(options.view).toBe('table');
  });

  it('clamps the height to 320–900 and falls back to 480 for a bad value', () => {
    expect(parseMapViewerOptions({ height: 5000 }).height).toBe(900);
    expect(parseMapViewerOptions({ height: '5000' }).height).toBe(900);
    expect(parseMapViewerOptions({ height: 100 }).height).toBe(320);
    expect(parseMapViewerOptions({ height: 'abc' }).height).toBe(480);
    expect(parseMapViewerOptions({ height: '' }).height).toBe(480);
    expect(parseMapViewerOptions({ height: Number.NaN }).height).toBe(480);
    expect(parseMapViewerOptions({ height: { px: 600 } }).height).toBe(480);
    expect(parseMapViewerOptions({ height: '600.4' }).height).toBe(600);
  });

  it('falls back to the map view and to Romanian for unknown values', () => {
    expect(parseMapViewerOptions({ view: 'chart' }).view).toBe('map');
    expect(parseMapViewerOptions({ view: 'analytics' }).view).toBe('map');
    expect(parseMapViewerOptions({ lang: 'fr' }).lang).toBe('ro');
    expect(parseMapViewerOptions({ lang: 'en' }).lang).toBe('en');
  });

  it('reads switches from router values and from strings, and ignores anything else', () => {
    expect(parseMapViewerOptions({ table: false, legend: 'false', title: 0, description: '0' })).toMatchObject({
      table: false,
      legend: false,
      title: false,
      description: false,
    });
    expect(parseMapViewerOptions({ seriesSwitch: 'off' }).seriesSwitch).toBe(true);
    expect(parseMapViewerOptions({ table: 'true', legend: 1 })).toMatchObject({ table: true, legend: true });
  });

  it('takes the series id as text, numeric ids included, and drops an empty one', () => {
    expect(parseMapViewerOptions({ series: 'expenses' }).seriesId).toBe('expenses');
    expect(parseMapViewerOptions({ series: 123456 }).seriesId).toBe('123456');
    expect(parseMapViewerOptions({ series: '  ' }).seriesId).toBeUndefined();
    expect(parseMapViewerOptions({ series: ['a'] }).seriesId).toBeUndefined();
  });

  it('never throws on hostile input', () => {
    const hostile = Object.create(null) as Record<string, unknown>;
    hostile.height = Symbol('h');
    hostile.view = { toString: () => { throw new Error('boom'); } };
    expect(() => parseMapViewerOptions(hostile)).not.toThrow();
  });
});
