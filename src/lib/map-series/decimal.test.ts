import { describe, expect, it } from 'vitest';
import { MapDecimal, createMapDecimalNormalizer, getMapDecimalRange, normalizeMapDecimal, readMapDecimal, sumMapDecimals, mapDecimalToRenderNumber } from './decimal';
import { calculateMapSeriesValues } from './calculation';
import { parseGroupedSeriesWideCsv, serializeGroupedSeriesWideMatrixCsv } from './csv';
import { applyAdvancedMapAnalyticsValueFilters } from './value-filters';
import { classifyValue, generateSequentialBins, getContinuousGradientColor, validateBinsConfig } from '@/lib/map-bins/bins';
import {
  AdvancedMapAnalyticsBinsPresetConfigSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  createDefaultAdvancedMapAnalyticsStatsValueFilterRule,
} from '@/schemas/advanced-map-analytics';

const LOW = '9007199254740992';
const HIGH = '9007199254740993';

describe('map decimal source values', () => {
  it('reuses exact bounds for a layer, including values indistinguishable as doubles', () => {
    const normalize = createMapDecimalNormalizer(LOW, HIGH);
    expect([undefined, 'NaN', '1_000', ''].map(normalize)).toEqual([undefined, undefined, undefined, undefined]);
    expect(['0', LOW, LOW + '.25', LOW + '.5', HIGH, '1e100'].map(normalize)).toEqual([0, 0, 0.25, 0.5, 1, 1]);
    expect(['0', '-0', '1'].map(createMapDecimalNormalizer(0, 0))).toEqual([0, 0, 0.5]);
    expect(createMapDecimalNormalizer('-1e309', '1e309')('0')).toBe(0.5);
  });

  it('round trips adjacent large values and fractional text through CSV', () => {
    const rows = [
      { series_id: 's', siruta_code: '1', value: LOW },
      { series_id: 's', siruta_code: '2', value: HIGH },
      { series_id: 's', siruta_code: '3', value: '0.123456' },
    ];
    const parsed = parseGroupedSeriesWideCsv(serializeGroupedSeriesWideMatrixCsv(rows, ['s']), ['s']);
    expect([...parsed.valuesBySeriesId.get('s')!.values()]).toEqual(rows.map(row => row.value));
    expect(parsed.warnings).toEqual([]);
  });

  it('sums decimals and refuses incomplete groups or nonfinite results', () => {
    expect(sumMapDecimals(['0.1', '0.2'])).toBe('0.3');
    expect(sumMapDecimals([LOW, '1'])).toBe(HIGH);
    expect(sumMapDecimals(['10', undefined])).toBeUndefined();
    expect(sumMapDecimals(['10', 'NaN'])).toBeUndefined();
    expect(sumMapDecimals([])).toBeUndefined();
    expect(readMapDecimal('Infinity')).toBeUndefined();
    expect(readMapDecimal('1_000')).toBeUndefined();
  });

  it('refuses a numeric bin set that would omit unrepresentable values', () => {
    expect(generateSequentialBins(['10', '1e309'], 5, 'gradient', { startColor: '#000000', endColor: '#ffffff' })).toEqual([]);
    expect(mapDecimalToRenderNumber('invalid')).toBeUndefined();
    expect(mapDecimalToRenderNumber('')).toBeUndefined();
  });

  it('keeps numeric constant configuration and performs decimal arithmetic', () => {
    const source = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const calculation = createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation');
    if (calculation.type !== 'aggregated-series-calculation') throw new Error('Unexpected series');
    calculation.calculation = { op: 'sum', args: [source.id, 0.2] };
    const result = calculateMapSeriesValues({
      series: [source, calculation],
      baseValuesBySeriesId: new Map([[source.id, new Map([['1', '0.1']])]]),
    });
    expect(result.valuesBySeriesId.get(calculation.id)?.get('1')).toBe('0.3');
    expect(calculation.calculation.args[1]).toBe(0.2);
  });

  it('ranks distinct values exactly even when their difference is tiny', () => {
    const values = new Map([['s', new Map([['a', '10'], ['z', '10.0000000001']])]]);
    const rule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    rule.count = 1;
    rule.direction = 'top';
    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: values,
      displayValuesBySeriesId: values,
      activeSeriesId: 's',
      rules: [rule],
    });
    expect([...result.valuesBySeriesId.get('s')!.keys()]).toEqual(['z']);
  });

  it('keeps distinct large values at opposite ends of the color scale', () => {
    const range = getMapDecimalRange([LOW, HIGH], 5, 95);
    expect(range).toEqual({ min: LOW, max: HIGH });
    expect(normalizeMapDecimal(LOW, range.min, range.max)).toBe(0);
    expect(normalizeMapDecimal(HIGH, range.min, range.max)).toBe(1);
    const gradient = { startColor: '#000000', endColor: '#ffffff' };
    expect(getContinuousGradientColor(LOW, range, gradient, '#ff0000')).toBe('#000000');
    expect(getContinuousGradientColor(HIGH, range, gradient, '#ff0000')).toBe('#ffffff');
  });

  it('orders a range as the decimals order, also where two values round to the same double (Astra fix wave 13)', () => {
    // Built at run time: a 17-digit text and its neighbour, one double apart in decimals only.
    const big = `9${'0'.repeat(15)}1`;
    const bigger = `9${'0'.repeat(15)}3`;
    const values = ['5', bigger, '-0.5', '1e400', big, '0.1', '2e400', '0.10', '-1e400', undefined, 'x'];
    const bySlowSort = values
      .map(readMapDecimal)
      .filter((value): value is string => value !== undefined)
      .sort((left, right) => new MapDecimal(left).comparedTo(right));
    expect(getMapDecimalRange(values)).toEqual({ min: bySlowSort[0], max: bySlowSort[bySlowSort.length - 1] });
    expect(getMapDecimalRange(values, 0, 100)).toEqual({ min: '-1e400', max: '2e400' });
    expect(getMapDecimalRange([bigger, big], 0, 50)).toEqual({ min: big, max: bigger });
  });

  it('reads a render number as the Decimal reads it, without one (Astra fix wave 13)', () => {
    const long = `1${'2'.repeat(20)}.${'7'.repeat(20)}`;
    const texts = ['0', '-0', '0.1', '.5', '5.', '+3', '1E5', '2.5e-3', ' 12 ', long, `-${long}`, `0.${'0'.repeat(20)}1`, '1e400', '-1e400', '1e-400', '0e999', '12abc', 'NaN', '', 7, 0.1, Number.NaN];
    for (const text of texts) {
      const read = readMapDecimal(text);
      const viaDecimal = read === undefined ? undefined : new MapDecimal(read).toNumber();
      expect(mapDecimalToRenderNumber(text)).toBe(viaDecimal !== undefined && Number.isFinite(viaDecimal) ? viaDecimal : undefined);
    }
  });

  it('compares source decimals against the existing numeric bin controls', () => {
    const config = AdvancedMapAnalyticsBinsPresetConfigSchema.parse({ bins: [
      { min: 0, max: 1, color: '#000000' },
      { min: 1, max: null, color: '#ffffff' },
    ] });
    expect(classifyValue('0.99999999999999999999', config).color).toBe('#000000');
    expect(classifyValue('1', config).color).toBe('#ffffff');
  });

  it.each(['9007199254740995', '-9007199254740995', '0.000001', '0.1234567', '0.0000006', '-0.1234567'])('automatic numeric bins include the original value %s', value => {
    const bins = generateSequentialBins([value], 5, 'gradient', { startColor: '#000000', endColor: '#ffffff' });
    const config = AdvancedMapAnalyticsBinsPresetConfigSchema.parse({ bins });
    expect(validateBinsConfig(config).isValid).toBe(true);
    expect(classifyValue(value, config).isNoData).toBe(false);
  });
});
