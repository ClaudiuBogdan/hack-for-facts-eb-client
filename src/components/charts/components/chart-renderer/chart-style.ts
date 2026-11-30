import { createContext, useContext } from 'react';

/**
 * How the time-series charts are drawn.
 * - `classic`: as every page has drawn them so far. The default: a chart outside a provider never changes.
 * - `refined`: the charts page redesign's look — horizontal hairlines only, no axis lines or tick marks, the unit
 *   written once above its axis, a zero line, a left-aligned legend, a compact tooltip, and annotations drawn
 *   above the lines and dots.
 * - `thumbnail`: a chart list's small picture — the lines or bars alone: no axes, grid, legend, tooltip or dots.
 */
export type ChartStyle = 'classic' | 'refined' | 'thumbnail';

/** Set with `<ChartStyleContext.Provider value="refined">` around a `ChartRenderer`. */
export const ChartStyleContext = createContext<ChartStyle>('classic');

export function useChartStyle(): ChartStyle {
  return useContext(ChartStyleContext);
}

/** Above lines (400), dots (600), the hover dot (1200) and labels (2000): an annotation is read over the data it points at. */
export const ANNOTATION_Z_INDEX = 2500;

/** A series with more points than this is drawn as a plain line: dots on every month would only blur it. */
export const MAX_POINTS_WITH_DOTS = 24;
