import type { Decimal } from 'decimal.js';
import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics';
import { MapDecimal, readMapDecimal } from './decimal';
import { isFinancialPerCapita } from './financial-groups';
import type { MapSeriesVector } from './interfaces';

export type GroupAggregation = 'sum' | 'server' | 'not_additive';

export interface GroupAggregate {
  readonly value: string | undefined;
  readonly membersWithValue: number;
  readonly memberCount: number;
  readonly status: 'complete' | 'partial' | 'empty' | 'not_additive';
}

// INS and uploaded-dataset unit texts (Romanian or English) for percentages, rates (per mille, "la 1000 locuitori",
// per inhabitant) and densities ("pe km pătrat", "/km²"). Matched without diacritics.
const NOT_ADDITIVE_UNIT_PATTERNS: readonly RegExp[] = [
  /[%‰]/,
  /\b(?:procent|percent|promil|per ?mille|per[- ]thousand)/,
  /\b(?:rata|rate|ratio)\b/,
  /\bdensit/,
  /\b(?:pe|per)\s+km\b|\/\s*km\b/,
  /\bla\s+\d/,
  /\b(?:pe|per)\s+(?:locuitor|persoana|capita|inhabitant|person)\b|\/\s*(?:locuitor|loc\b|persoana|capita|inhabitant|person)/,
];

function isNotAdditiveUnit(unit: string | undefined): boolean {
  const text = (unit ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  return text.length > 0 && NOT_ADDITIVE_UNIT_PATTERNS.some(pattern => pattern.test(text));
}

/** `resolvedUnit` (the unit the data came with) decides only when the series has no unit of its own. */
export function seriesGroupAggregation(series: MapSupportedSeries | undefined, resolvedUnit?: string): GroupAggregation {
  if (isFinancialPerCapita(series)) return 'server';
  if (series?.type === 'ins-series' || series?.type === 'uploaded-map-dataset') {
    const unit = series.unit?.trim() ? series.unit : resolvedUnit;
    if (isNotAdditiveUnit(unit)) return 'not_additive';
  }
  return 'sum';
}

/** A group adds the members that have a value; members without one are counted, never read as zero. */
export function aggregateGroupMembers(params: {
  memberCodes: readonly string[];
  values: MapSeriesVector | undefined;
  aggregation: GroupAggregation;
}): GroupAggregate {
  const memberValues = params.memberCodes
    .map(code => readMapDecimal(params.values?.get(code)))
    .filter((value): value is string => value !== undefined);
  const membersWithValue = memberValues.length;
  const memberCount = params.memberCodes.length;

  if (params.aggregation !== 'sum') {
    return { value: undefined, membersWithValue, memberCount, status: 'not_additive' };
  }
  if (membersWithValue === 0) {
    return { value: undefined, membersWithValue, memberCount, status: 'empty' };
  }

  const total = memberValues.reduce<Decimal>((sum, value) => sum.plus(value), new MapDecimal(0));
  return {
    value: readMapDecimal(total.toString()),
    membersWithValue,
    memberCount,
    status: membersWithValue === memberCount ? 'complete' : 'partial',
  };
}
