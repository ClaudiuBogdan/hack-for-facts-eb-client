export const defaultYearRange = {
  start: 2016,
  end: 2026,
};

export const DEFAULT_SELECTED_YEAR = 2026;

/** The years a chart's year range may name. Wider spans come only from a crafted address. */
const CHART_YEAR_LIMITS = { first: 1900, last: 2100 } as const;

/**
 * The bounds of a chart's year range that a chart can use: a whole year from 1900 to 2100. A bound outside them,
 * which only a crafted link writes, is read as missing (open on its side), so no code ever counts a billion years.
 */
export function chartYearBounds(yearRange?: { readonly start?: number; readonly end?: number }): { start?: number; end?: number } {
  const usable = (year: number | undefined): year is number =>
    year !== undefined && Number.isInteger(year) && year >= CHART_YEAR_LIMITS.first && year <= CHART_YEAR_LIMITS.last;
  return { ...(usable(yearRange?.start) ? { start: yearRange.start } : {}), ...(usable(yearRange?.end) ? { end: yearRange.end } : {}) };
}

export const defaultExecutionPeriodStartYear = defaultYearRange.start;
export const defaultCommitmentsPeriodStartYear = 2019;

export function createDefaultExecutionYearReportPeriod() {
  const latestDefaultYear = String(DEFAULT_SELECTED_YEAR);
  return {
    type: 'YEAR' as const,
    selection: {
      interval: {
        start: latestDefaultYear,
        end: latestDefaultYear,
      },
    },
  };
}

export function createDefaultCommitmentsYearReportPeriod() {
  const latestDefaultYear = String(defaultYearRange.end);
  return {
    type: 'YEAR' as const,
    selection: {
      interval: {
        start: latestDefaultYear,
        end: latestDefaultYear,
      },
    },
  };
}

export const CHART_TYPES = ['line', 'bar', 'area', 'bar-aggr', 'pie-aggr', 'treemap-aggr', 'sankey-aggr'] as const;

export const DEFAULT_CHART_CONFIG = {
    chartType: 'line' as (typeof CHART_TYPES)[number],
    color: '#0062ff',
    showDataLabels: false,
    showGridLines: true,
    showLegend: true,
    showRelativeValues: false,
    showTooltip: true,
    editAnnotations: true,
    showAnnotations: true,
};

/**
 * A factory, not a constant: `id`, `createdAt` and `updatedAt` have to be
 * minted per chart. As a module-level object literal these were evaluated once
 * at import, so every chart falling back to this default shared one UUID and
 * one timestamp — on the SSR server, the timestamp of process start.
 */
export const createDefaultChart = () => ({
    id: crypto.randomUUID(),
    title: '',
    description: '',
    config: DEFAULT_CHART_CONFIG,
    series: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    annotations: [],
});
