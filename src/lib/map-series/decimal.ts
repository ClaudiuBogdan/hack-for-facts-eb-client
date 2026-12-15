import { Decimal } from 'decimal.js';

// Match budget arithmetic: 40 significant digits and half-even rounding.
// Existing numeric inputs retain their current precision (user decision).
export const MapDecimal = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN });
const DECIMAL_TEXT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

export function readMapDecimal(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim();
  return parseDecimalText(text) ? text : undefined;
}

export function compareMapDecimals(left: string, right: string | number): number {
  return new MapDecimal(left).comparedTo(right);
}

/** A sum is defined only when every member contributes a value. */
export function sumMapDecimals(values: readonly (string | undefined)[]): string | undefined {
  if (values.length === 0 || values.some(value => readMapDecimal(value) === undefined)) return undefined;
  return readMapDecimal(values.reduce<Decimal>((sum, value) => sum.plus(value!), new MapDecimal(0)).toString());
}

/**
 * Use only at drawing boundaries, after arithmetic/comparison has finished. The nearest double to the decimal text, read
 * without a Decimal: a Decimal keeps every digit of its text, so its `toNumber()` is that same nearest double, and a text
 * too large for a double is not finite either way.
 */
export function mapDecimalToRenderNumber(value: string | number | undefined): number | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim();
  if (!DECIMAL_TEXT.test(text)) return undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

/** Match the map's floor/ceil percentile selection without rounding source values. */
export function getMapDecimalRange(values: Iterable<string | number | undefined>, lower = 0, upper = 100): { min: string; max: string } {
  return getMapDecimalRanges(values, lower, upper)?.colourRange ?? { min: '0', max: '0' };
}

/** Keep the observed endpoints and the colour limits from the same sort. */
export function getMapDecimalRanges(values: Iterable<string | number | undefined>, lower: number, upper: number) {
  // Ordered by the nearest double first (cheap), by the decimals only where two round to the same double: the same
  // order as `compareMapDecimals` alone (rounding keeps order), without a Decimal for every comparison of the sort.
  const sorted = [...values]
    .map(readMapDecimal)
    .filter((value): value is string => value !== undefined)
    .map((text) => ({ text, number: Number(text) }))
    .sort((left, right) => left.number - right.number || compareMapDecimals(left.text, right.text))
    .map((entry) => entry.text);
  if (sorted.length === 0) return undefined;
  const lowIndex = Math.floor(Math.max(0, Math.min(100, lower)) / 100 * (sorted.length - 1));
  const highIndex = Math.ceil(Math.max(0, Math.min(100, upper)) / 100 * (sorted.length - 1));
  const min = sorted[lowIndex]!;
  const max = sorted[highIndex]!;
  const dataRange = { min: sorted[0]!, max: sorted[sorted.length - 1]! };
  return { dataRange, colourRange: compareMapDecimals(min, max) === 0 ? dataRange : { min, max } };
}

function parseDecimalText(text: string): Decimal | undefined {
  if (!DECIMAL_TEXT.test(text)) return undefined;
  const decimal = new MapDecimal(text);
  return decimal.isFinite() ? decimal : undefined;
}

/** Parse the bounds and compute the span once for a whole layer. Round only the final drawing ratio. */
export function createMapDecimalNormalizer(min: string | number, max: string | number) {
  const lower = parseDecimalText(String(min).trim());
  const upper = parseDecimalText(String(max).trim());
  const span = lower && upper && upper.gt(lower) ? upper.minus(lower) : undefined;
  return (value: string | number | undefined): number | undefined => {
    if (value === undefined) return undefined;
    const decimal = parseDecimalText(String(value).trim());
    if (!decimal) return undefined;
    if (!lower || !upper) return 0.5;
    if (!span) return decimal.isZero() ? 0 : 0.5;
    if (decimal.lte(lower)) return 0;
    if (decimal.gte(upper)) return 1;
    return decimal.minus(lower).div(span).toNumber();
  };
}

export function normalizeMapDecimal(value: string | number, min: string | number, max: string | number): number {
  return createMapDecimalNormalizer(min, max)(value) ?? 0.5;
}
