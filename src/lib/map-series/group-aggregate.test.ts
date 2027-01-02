import { describe, expect, it } from 'vitest';
import {
  UploadedMapDatasetSeriesConfigurationSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import type { Calculation } from '@/schemas/charts';
import { aggregateGroupMembers, seriesGroupAggregation } from './group-aggregate';

function executionSeries(normalization: 'total' | 'per_capita' | 'per_capita_euro' | 'percent_gdp'): MapSupportedSeries {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  if (series.type !== 'line-items-aggregated-yearly') throw new Error('Expected an execution series.');
  return { ...series, filter: { ...series.filter, normalization } };
}

function insSeries(unit: string): MapSupportedSeries {
  return { ...createDefaultAdvancedMapAnalyticsSeries('ins-series'), unit };
}

describe('aggregateGroupMembers', () => {
  it('sums the members that have a value and counts them', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['1', '2', '3'],
      values: new Map([['1', '10'], ['2', undefined], ['3', '5']]),
      aggregation: 'sum',
    })).toEqual({ value: '15', membersWithValue: 2, memberCount: 3, status: 'partial' });
  });

  it('a member with no shape counts as a member with no value', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['179132', '2'],
      values: new Map([['2', '7']]),
      aggregation: 'sum',
    })).toEqual({ value: '7', membersWithValue: 1, memberCount: 2, status: 'partial' });
  });

  it('no member with a value is empty, not zero', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['1', '2'],
      values: new Map([['1', undefined]]),
      aggregation: 'sum',
    })).toEqual({ value: undefined, membersWithValue: 0, memberCount: 2, status: 'empty' });
    expect(aggregateGroupMembers({ memberCodes: ['1'], values: undefined, aggregation: 'sum' }))
      .toEqual({ value: undefined, membersWithValue: 0, memberCount: 1, status: 'empty' });
  });

  it('every member with a value is complete', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['1', '2'],
      values: new Map([['1', '0.1'], ['2', '0.2']]),
      aggregation: 'sum',
    })).toEqual({ value: '0.3', membersWithValue: 2, memberCount: 2, status: 'complete' });
  });

  it('an unreadable value counts as no value', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['1', '2'],
      values: new Map([['1', 'NaN'], ['2', '4']]),
      aggregation: 'sum',
    })).toEqual({ value: '4', membersWithValue: 1, memberCount: 2, status: 'partial' });
  });

  it('not_additive never sums', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['1', '2'],
      values: new Map([['1', '10'], ['2', '5']]),
      aggregation: 'not_additive',
    })).toEqual({ value: undefined, membersWithValue: 2, memberCount: 2, status: 'not_additive' });
  });

  it('server values are left to the server', () => {
    expect(aggregateGroupMembers({
      memberCodes: ['1', '2'],
      values: new Map([['1', '10']]),
      aggregation: 'server',
    })).toEqual({ value: undefined, membersWithValue: 1, memberCount: 2, status: 'not_additive' });
  });
});

describe('seriesGroupAggregation', () => {
  it('adds execution totals', () => {
    expect(seriesGroupAggregation(executionSeries('total'))).toBe('sum');
  });

  it('leaves execution per-inhabitant values to the server', () => {
    expect(seriesGroupAggregation(executionSeries('per_capita'))).toBe('server');
    expect(seriesGroupAggregation(executionSeries('per_capita_euro'))).toBe('server');
  });

  it('leaves commitments per-inhabitant values to the server', () => {
    const series = createDefaultAdvancedMapAnalyticsSeries('commitments-analytics');
    if (series.type !== 'commitments-analytics') throw new Error('Expected a commitments series.');
    expect(seriesGroupAggregation({ ...series, filter: { ...series.filter, normalization: 'per_capita' } })).toBe('server');
  });

  it('does not add INS percentages, rates or densities', () => {
    for (const unit of ['%', 'Procente', 'percent', '‰', 'Promile', 'Rata la 1000 locuitori', 'Numar nascuti-vii la 1000 locuitori', 'Locuitori pe km patrat', 'loc./km²', 'Densitatea populației', 'lei / locuitor']) {
      expect(seriesGroupAggregation(insSeries(unit)), unit).toBe('not_additive');
    }
  });

  it('adds INS counts and amounts', () => {
    for (const unit of ['', 'persoane', 'Numar persoane', 'lei', 'mii lei', 'număr', 'Hectare', 'Kilometri']) {
      expect(seriesGroupAggregation(insSeries(unit)), unit).toBe('sum');
    }
  });

  it('reads the resolved unit when the INS series has none of its own', () => {
    expect(seriesGroupAggregation(insSeries(''), '%')).toBe('not_additive');
    expect(seriesGroupAggregation(insSeries(''), 'persoane')).toBe('sum');
    expect(seriesGroupAggregation(insSeries('persoane'), '%')).toBe('sum');
  });

  it('decides uploaded datasets by their unit', () => {
    const uploaded = (unit: string) => UploadedMapDatasetSeriesConfigurationSchema.parse({
      type: 'uploaded-map-dataset',
      datasetId: '00000000-0000-4000-8000-000000000001',
      unit,
    });
    expect(seriesGroupAggregation(uploaded(''))).toBe('sum');
    expect(seriesGroupAggregation(uploaded('RON'))).toBe('sum');
    expect(seriesGroupAggregation(uploaded('%'))).toBe('not_additive');
    expect(seriesGroupAggregation(uploaded(''), '%')).toBe('not_additive');
  });

  it('does not add a calculation whose unit is a percentage or a rate, its own or the one it resolved to', () => {
    // A calculation of no unit of its own takes its operands' (`calculateMapSeriesValues`).
    const calculation = { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), unit: '' } as MapSupportedSeries
    expect(seriesGroupAggregation(calculation, '%')).toBe('not_additive')
    expect(seriesGroupAggregation({ ...calculation, unit: '%' } as MapSupportedSeries)).toBe('not_additive')
    expect(seriesGroupAggregation(calculation, 'lei / locuitor')).toBe('not_additive')
    expect(seriesGroupAggregation(calculation, 'RON')).toBe('sum')
    expect(seriesGroupAggregation(calculation)).toBe('sum')
  })

  it.each<[string, Calculation, string]>([
    ['a ratio of two series', { op: 'divide', args: ['a', 'b'] }, 'not_additive'],
    ['a growth in percent', { op: 'multiply', args: [{ op: 'divide', args: [{ op: 'subtract', args: ['a', 'b'] }, 'b'] }, 100] }, 'not_additive'],
    ['a product of two series', { op: 'multiply', args: ['a', 'b'] }, 'not_additive'],
    ['a plain number over a series', { op: 'divide', args: [1, 'a'] }, 'not_additive'],
    ['a difference', { op: 'subtract', args: ['a', 'b'] }, 'sum'],
    ['a series with its sign turned', { op: 'subtract', args: [0, 'a'] }, 'sum'],
    ['a series in thousands', { op: 'divide', args: [{ op: 'sum', args: ['a', 'b'] }, 1000] }, 'sum'],
    ['a scaled series', { op: 'multiply', args: [2, 'a', { op: 'divide', args: [1, 4] }] }, 'sum'],
  ])('knows from the calculation whether %s adds up, whatever unit it says', (_name, calculation, expected) => {
    const series = { ...createDefaultAdvancedMapAnalyticsSeries('aggregated-series-calculation'), unit: 'RON', calculation } as MapSupportedSeries
    expect(seriesGroupAggregation(series)).toBe(expected)
  })

  it('adds a financial series as % of GDP (shares of the same GDP), whatever its unit says; a total in RON too', () => {
    expect(seriesGroupAggregation(executionSeries('percent_gdp'), '% PIB')).toBe('sum')
    expect(seriesGroupAggregation(executionSeries('percent_gdp'), '%')).toBe('sum')
    expect(seriesGroupAggregation(executionSeries('total'), 'RON')).toBe('sum')
  })

  it('adds grouped-value series', () => {
    expect(seriesGroupAggregation(createDefaultAdvancedMapAnalyticsSeries('map-grouped-value-series'))).toBe('sum');
  });

  it('adds when there is no series', () => {
    expect(seriesGroupAggregation(undefined)).toBe('sum');
  });
});
