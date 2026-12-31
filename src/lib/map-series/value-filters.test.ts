import { describe, expect, it } from 'vitest';
import { applyAdvancedMapAnalyticsValueFilters } from '@/lib/map-series/value-filters';
import {
  createDefaultAdvancedMapAnalyticsStatsValueFilterRule,
  createDefaultAdvancedMapAnalyticsValueFilterRule,
} from '@/schemas/advanced-map-analytics';
import type { MapSeriesVectorCache } from '@/lib/map-series/interfaces';

function createVectorCache(values: Record<string, Record<string, number | undefined>>): MapSeriesVectorCache {
  const cache: MapSeriesVectorCache = new Map();

  for (const [seriesId, vectorValues] of Object.entries(values)) {
    cache.set(seriesId, new Map(Object.entries(vectorValues).map(([key, value]) => [key, value === undefined ? undefined : String(value)])));
  }

  return cache;
}

describe('applyAdvancedMapAnalyticsValueFilters', () => {
  it('evaluates mixed AND/OR rules left-to-right', () => {
    const allValuesBySeriesId = createVectorCache({
      active: {
        s1: 5,
        s2: 15,
        s3: 25,
        s4: 35,
      },
    });

    const firstRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    firstRule.operator = 'lt';
    firstRule.value = 30;

    const secondRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    secondRule.joinWithPrevious = 'OR';
    secondRule.operator = 'gt';
    secondRule.value = 10;

    const thirdRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    thirdRule.joinWithPrevious = 'AND';
    thirdRule.operator = 'lt';
    thirdRule.value = 20;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId,
      displayValuesBySeriesId: allValuesBySeriesId,
      activeSeriesId: 'active',
      rules: [firstRule, secondRule, thirdRule],
    });

    const filteredVector = result.valuesBySeriesId.get('active');
    expect(filteredVector?.has('s1')).toBe(true);
    expect(filteredVector?.has('s2')).toBe(true);
    expect(filteredVector?.has('s3')).toBe(false);
    expect(filteredVector?.has('s4')).toBe(false);
  });

  it('evaluates AND stats rules on current band', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 10,
        s2: 9,
        s3: 8,
        s4: 7,
        s5: 6,
      },
    });

    const thresholdRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    thresholdRule.operator = 'lt';
    thresholdRule.value = 9;

    const rankRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    rankRule.joinWithPrevious = 'AND';
    rankRule.direction = 'top';
    rankRule.count = 1;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [thresholdRule, rankRule],
    });

    const filteredVector = result.valuesBySeriesId.get('active');
    expect(filteredVector?.has('s3')).toBe(true);
    expect(filteredVector?.size).toBe(1);
  });

  it('evaluates OR stats rules on global baseline and unions results', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 10,
        s2: 9,
        s3: 8,
        s4: 7,
        s5: 6,
      },
    });

    const thresholdRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    thresholdRule.operator = 'lt';
    thresholdRule.value = 9;

    const rankRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    rankRule.joinWithPrevious = 'OR';
    rankRule.direction = 'top';
    rankRule.count = 1;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [thresholdRule, rankRule],
    });

    const filteredVector = result.valuesBySeriesId.get('active');
    expect(filteredVector?.has('s1')).toBe(true);
    expect(filteredVector?.has('s3')).toBe(true);
    expect(filteredVector?.has('s4')).toBe(true);
    expect(filteredVector?.has('s5')).toBe(true);
    expect(filteredVector?.size).toBe(4);
  });

  it('numbers a failed rule as the list does, the switched-off rules before it included', () => {
    const valuesBySeriesId = createVectorCache({ active: { s1: 5, s2: 5 } });
    const switchedOff = createDefaultAdvancedMapAnalyticsValueFilterRule();
    switchedOff.enabled = false;
    const zscoreRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('zscore');

    const { warnings } = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [switchedOff, zscoreRule],
    });

    expect(warnings.map((warning) => warning.type)).toContain('value_filter_invalid_rule');
    expect(warnings.map((warning) => warning.details?.ruleIndex)).toEqual(warnings.map(() => 1));
  });

  it('skips disabled rules', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 5,
        s2: 15,
      },
    });

    const enabledRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    enabledRule.operator = 'gt';
    enabledRule.value = 0;

    const disabledRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    disabledRule.enabled = false;
    disabledRule.operator = 'lt';
    disabledRule.value = 0;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [enabledRule, disabledRule],
    });

    expect(result.valuesBySeriesId.get('active')?.size).toBe(2);
    expect(result.warnings).toEqual([]);
  });

  it('supports all threshold operators with undefined-safe semantics', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        match: 10,
        nearbyDistinct: 10 + 1e-10,
        below: 9,
        above: 11,
        undefinedValue: undefined,
      },
    });

    const baseRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    baseRule.operator = 'eq';
    baseRule.value = 10;
    const eqResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [baseRule],
    });
    expect(eqResult.valuesBySeriesId.get('active')?.has('match')).toBe(true);
    expect(eqResult.valuesBySeriesId.get('active')?.has('nearbyDistinct')).toBe(false);
    expect(eqResult.valuesBySeriesId.get('active')?.has('below')).toBe(false);

    const neqRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    neqRule.operator = 'neq';
    neqRule.value = 10;
    const neqResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [neqRule],
    });
    expect(neqResult.valuesBySeriesId.get('active')?.has('below')).toBe(true);
    expect(neqResult.valuesBySeriesId.get('active')?.has('undefinedValue')).toBe(false);

    const betweenRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    betweenRule.operator = 'between';
    betweenRule.value = 9;
    betweenRule.secondValue = 10;
    const betweenResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [betweenRule],
    });
    expect(betweenResult.valuesBySeriesId.get('active')?.has('below')).toBe(true);
    expect(betweenResult.valuesBySeriesId.get('active')?.has('match')).toBe(true);
    expect(betweenResult.valuesBySeriesId.get('active')?.has('above')).toBe(false);

    const notBetweenRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    notBetweenRule.operator = 'not_between';
    notBetweenRule.value = 9;
    notBetweenRule.secondValue = 10;
    const notBetweenResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [notBetweenRule],
    });
    expect(notBetweenResult.valuesBySeriesId.get('active')?.has('above')).toBe(true);
    expect(notBetweenResult.valuesBySeriesId.get('active')?.has('below')).toBe(false);

    const isUndefinedRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    isUndefinedRule.operator = 'is_undefined';
    const isUndefinedResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [isUndefinedRule],
    });
    expect(isUndefinedResult.valuesBySeriesId.get('active')?.has('undefinedValue')).toBe(true);

    const isDefinedRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    isDefinedRule.operator = 'is_defined';
    const isDefinedResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [isDefinedRule],
    });
    expect(isDefinedResult.valuesBySeriesId.get('active')?.has('undefinedValue')).toBe(false);
  });

  it('supports percentile, rank and median stats rules', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 1,
        s2: 2,
        s3: 3,
        s4: 4,
        s5: 100,
      },
    });

    const percentileRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('percentile_band');
    percentileRule.minPercentile = 0;
    percentileRule.maxPercentile = 50;

    const percentileResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [percentileRule],
    });

    expect(percentileResult.valuesBySeriesId.get('active')?.has('s1')).toBe(true);
    expect(percentileResult.valuesBySeriesId.get('active')?.has('s3')).toBe(true);
    expect(percentileResult.valuesBySeriesId.get('active')?.has('s4')).toBe(false);

    const rankRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    rankRule.direction = 'top';
    rankRule.count = 2;

    const rankResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [rankRule],
    });

    expect(rankResult.valuesBySeriesId.get('active')?.has('s5')).toBe(true);
    expect(rankResult.valuesBySeriesId.get('active')?.has('s4')).toBe(true);
    expect(rankResult.valuesBySeriesId.get('active')?.size).toBe(2);

    const medianRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('median_compare');
    medianRule.mode = 'gte';

    const medianResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [medianRule],
    });

    expect(medianResult.valuesBySeriesId.get('active')?.has('s3')).toBe(true);
    expect(medianResult.valuesBySeriesId.get('active')?.has('s5')).toBe(true);
    expect(medianResult.valuesBySeriesId.get('active')?.has('s1')).toBe(false);
  });

  it('supports zscore, iqr and robust z-score stats rules', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 1,
        s2: 2,
        s3: 3,
        s4: 4,
        s5: 100,
      },
    });

    const zScoreRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('zscore');
    zScoreRule.mode = 'abs_gte';
    zScoreRule.threshold = 1;

    const zScoreResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [zScoreRule],
    });

    expect(zScoreResult.valuesBySeriesId.get('active')?.has('s5')).toBe(true);

    const iqrRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('iqr_outlier');
    iqrRule.side = 'upper';
    iqrRule.multiplier = 1.5;

    const iqrResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [iqrRule],
    });

    expect(iqrResult.valuesBySeriesId.get('active')?.has('s5')).toBe(true);
    expect(iqrResult.valuesBySeriesId.get('active')?.size).toBe(1);

    const madRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('mad_robust_zscore');
    madRule.threshold = 2;

    const madResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [madRule],
    });

    expect(madResult.valuesBySeriesId.get('active')?.has('s5')).toBe(true);
    expect(madResult.valuesBySeriesId.get('active')?.size).toBe(1);
  });

  it('uses deterministic rank tie-breaking by siruta code', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s2: 10,
        s1: 10,
        s3: 9,
      },
    });

    const rankRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('rank');
    rankRule.direction = 'top';
    rankRule.count = 1;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [rankRule],
    });

    expect(result.valuesBySeriesId.get('active')?.has('s1')).toBe(true);
    expect(result.valuesBySeriesId.get('active')?.size).toBe(1);
  });

  it('filters display vectors by rules targeting non-display series', () => {
    const allValuesBySeriesId = createVectorCache({
      active: {
        s1: 100,
        s2: 200,
      },
      population: {
        s1: 5000,
        s2: 2000,
      },
    });

    const displayValuesBySeriesId = createVectorCache({
      active: {
        s1: 100,
        s2: 200,
      },
    });

    const populationRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    populationRule.seriesRef = {
      mode: 'series',
      seriesId: 'population',
    };
    populationRule.operator = 'gte';
    populationRule.value = 3000;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId,
      displayValuesBySeriesId,
      activeSeriesId: 'active',
      rules: [populationRule],
    });

    const filteredDisplay = result.valuesBySeriesId.get('active');
    expect(filteredDisplay?.has('s1')).toBe(true);
    expect(filteredDisplay?.has('s2')).toBe(false);
  });

  it('emits warnings for invalid rules and missing source series', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 10,
      },
    });

    const missingValueRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    missingValueRule.operator = 'gt';
    missingValueRule.value = undefined;

    const missingSeriesRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    missingSeriesRule.seriesRef = {
      mode: 'series',
      seriesId: 'missing-series',
    };
    missingSeriesRule.operator = 'is_defined';

    const missingActiveRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    missingActiveRule.seriesRef = {
      mode: 'active',
    };
    missingActiveRule.operator = 'is_defined';

    const invalidResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [missingValueRule, missingSeriesRule],
    });
    expect(
      invalidResult.warnings.some((warning) => warning.type === 'value_filter_invalid_rule')
    ).toBe(true);
    expect(
      invalidResult.warnings.some((warning) => warning.type === 'value_filter_missing_series')
    ).toBe(true);

    const missingActiveResult = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: undefined,
      rules: [missingActiveRule],
    });
    expect(
      missingActiveResult.warnings.some((warning) => warning.type === 'value_filter_missing_active_series')
    ).toBe(true);
  });

  it('explains why a z-score cannot be computed from just one observation', () => {
    const values = createVectorCache({ active: { s1: 10 } });
    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: values,
      displayValuesBySeriesId: values,
      activeSeriesId: 'active',
      rules: [createDefaultAdvancedMapAnalyticsStatsValueFilterRule('zscore')],
    });
    expect(result.warnings.map((warning) => warning.message)).toEqual([
      'Value filter rule 1: Z-score filter requires at least 2 defined values.',
      'Value filter rule 1 is invalid: Z-score filter requires at least 2 defined values.',
    ]);
  });

  it('emits stats warnings for invalid params and zero variance', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 10,
        s2: 10,
        s3: 10,
      },
    });

    const invalidPercentileRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('percentile_band');
    invalidPercentileRule.minPercentile = -10;
    invalidPercentileRule.maxPercentile = 90;

    const zeroVarianceRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('zscore');
    zeroVarianceRule.mode = 'abs_gte';
    zeroVarianceRule.threshold = 2;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [invalidPercentileRule, zeroVarianceRule],
    });

    expect(result.valuesBySeriesId.get('active')?.size).toBe(3);
    expect(result.warnings.some((warning) => warning.type === 'value_filter_stats_invalid_parameters')).toBe(true);
    expect(result.warnings.some((warning) => warning.type === 'value_filter_stats_zero_variance')).toBe(true);
  });

  it('emits stats no-defined warning when source has no numeric values', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: undefined,
        s2: undefined,
      },
    });

    const statsRule = createDefaultAdvancedMapAnalyticsStatsValueFilterRule('median_compare');

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [statsRule],
    });

    expect(result.warnings.some((warning) => warning.type === 'value_filter_stats_no_defined_values')).toBe(true);
    expect(result.valuesBySeriesId.get('active')?.size).toBe(2);
  });

  it('emits no-match warning when all rows are filtered out', () => {
    const valuesBySeriesId = createVectorCache({
      active: {
        s1: 10,
        s2: 20,
      },
    });

    const noMatchRule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    noMatchRule.operator = 'lt';
    noMatchRule.value = 0;

    const result = applyAdvancedMapAnalyticsValueFilters({
      allValuesBySeriesId: valuesBySeriesId,
      displayValuesBySeriesId: valuesBySeriesId,
      activeSeriesId: 'active',
      rules: [noMatchRule],
    });

    expect(result.valuesBySeriesId.get('active')?.size).toBe(0);
    expect(
      result.warnings.some((warning) => warning.type === 'value_filter_no_matches')
    ).toBe(true);
  });

  describe('with an active group set', () => {
    const groupWorkspaces = [{
      id: 'manual',
      key: 'manual',
      label: 'Manual groups',
      groups: [
        { id: 'g1', memberSirutaCodes: ['a', 'b'] },
        { id: 'g2', memberSirutaCodes: ['c'] },
      ],
    }];
    const valuesBySeriesId = createVectorCache({ active: { a: 10, b: undefined, c: 3 } });
    const rule = createDefaultAdvancedMapAnalyticsValueFilterRule();
    rule.operator = 'gt';
    rule.value = 5;

    it('filters a group by the members that have a value', () => {
      const result = applyAdvancedMapAnalyticsValueFilters({
        allValuesBySeriesId: valuesBySeriesId,
        displayValuesBySeriesId: valuesBySeriesId,
        domainsBySeriesId: new Map([['active', { type: 'uat' }]]),
        groupWorkspaces,
        activeGroupWorkspaceId: 'manual',
        activeSeriesId: 'active',
        rules: [rule],
      });

      expect(result.valuesBySeriesId.get('active')?.get('a')).toBe('10');
      expect(result.valuesBySeriesId.get('active')?.has('c')).toBe(false);
    });

    it('never sums a group of a series that cannot be added', () => {
      const completeValues = createVectorCache({ active: { a: 10, b: 1, c: 3 } });
      const result = applyAdvancedMapAnalyticsValueFilters({
        allValuesBySeriesId: completeValues,
        displayValuesBySeriesId: completeValues,
        domainsBySeriesId: new Map([['active', { type: 'uat' }]]),
        groupWorkspaces,
        activeGroupWorkspaceId: 'manual',
        groupAggregationBySeriesId: new Map([['active', 'not_additive']]),
        activeSeriesId: 'active',
        rules: [rule],
      });

      expect(result.valuesBySeriesId.get('active')?.size).toBe(0);
    });

    it('compares a per-inhabitant group by the server\'s value, as the map shows it (Astra 3)', () => {
      // Per-inhabitant members (2 and 3 lei) never add up to the group's 50: the server's value is the group's.
      const perCapita = createVectorCache({ active: { a: 2, b: 3, c: 1 } });
      const serverValue = (groupId: string, value: string | null) => ({
        memberTerritoryCodes: [], groupWorkspaceId: 'manual', groupId, sourceSeriesId: 'active', value, unit: 'RON/loc.', missingYears: [],
      });
      const result = applyAdvancedMapAnalyticsValueFilters({
        allValuesBySeriesId: perCapita,
        displayValuesBySeriesId: perCapita,
        domainsBySeriesId: new Map([['active', { type: 'uat' }]]),
        groupWorkspaces,
        activeGroupWorkspaceId: 'manual',
        groupAggregationBySeriesId: new Map([['active', 'server']]),
        serverGroupValuesBySeriesId: new Map([['active', new Map([['g1', serverValue('g1', '50')], ['g2', serverValue('g2', '4')]])]]),
        activeSeriesId: 'active',
        rules: [{ ...rule, value: 10 }],
      });

      expect(result.valuesBySeriesId.get('active')?.get('a')).toBe('2');
      expect(result.valuesBySeriesId.get('active')?.get('b')).toBe('3');
      expect(result.valuesBySeriesId.get('active')?.has('c')).toBe(false);
    });
  });
});
