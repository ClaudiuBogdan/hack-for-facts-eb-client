import type { Decimal } from 'decimal.js';
import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics';
import type { Operand } from '@/schemas/charts';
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

// Unit texts (Romanian or English) for percentages, rates (per mille, "la 1000 locuitori",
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

/**
 * Financial series as a share of GDP (`percent_gdp`): every UAT's amount over the same year's national GDP, so a group's
 * share is the sum of its members' shares, although the unit reads "%". Decided by the normalisation, not the unit text.
 */
function isFinancialShareOfGdp(series: MapSupportedSeries | undefined): boolean {
  return (series?.type === 'line-items-aggregated-yearly' || series?.type === 'commitments-analytics')
    && series.filter.normalization === 'percent_gdp';
}

function ownUnit(series: MapSupportedSeries | undefined): string | undefined {
  const unit = series && 'unit' in series ? (series as { unit?: unknown }).unit : undefined;
  return typeof unit === 'string' && unit.trim() ? unit : undefined;
}

/** Whether an operand is only plain numbers: it scales a series and carries no unit. */
function isPlainNumber(operand: Operand): boolean {
  return typeof operand === 'number' || (typeof operand === 'object' && operand.args.length > 0 && operand.args.every(isPlainNumber));
}

/** The one part a product or a quotient scales by plain numbers; none for a product or a ratio of two series. */
export function scaledOperand({ op, args }: Exclude<Operand, string | number>): Operand | undefined {
  const [scaled, ...others] = args.filter((arg) => !isPlainNumber(arg));
  return others.length === 0 && (op === 'multiply' || scaled === args[0]) ? scaled : undefined;
}

/** Sums, differences and scaled values of series add up over a group; a product or a ratio of series does not. */
function addsUp(operand: Operand): boolean {
  if (typeof operand !== 'object') return typeof operand === 'string';
  if (operand.op === 'sum' || operand.op === 'subtract') return operand.args.every((arg) => isPlainNumber(arg) || addsUp(arg));
  const scaled = scaledOperand(operand);
  return scaled !== undefined && addsUp(scaled);
}

/**
 * How a series' UAT values add up to a group, for every kind of series (calculations included): per-inhabitant
 * financial values come from the server; a percentage, a rate, a density or a ratio of series is not added up.
 * `resolvedUnit` (the unit the data came with) decides only when the series has no unit of its own.
 */
export function seriesGroupAggregation(series: MapSupportedSeries | undefined, resolvedUnit?: string): GroupAggregation {
  if (isFinancialPerCapita(series)) return 'server';
  if (isFinancialShareOfGdp(series)) return 'sum';
  if (isNotAdditiveUnit(ownUnit(series) ?? resolvedUnit)) return 'not_additive';
  if (series?.type === 'aggregated-series-calculation' && !addsUp(series.calculation)) return 'not_additive';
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
