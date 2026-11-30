/**
 * The Hartă view's shades, written out in full so Tailwind sees every class. A share or a gap takes the design
 * system's five navy choropleth steps (DESIGN.md); a change either way takes three amber shades for a loss and three
 * navy shades for a gain, the largest the darkest.
 */

/** The five shades of a share or a gap, light to dark. */
export const SHADES = ['fill-choropleth-1', 'fill-choropleth-2', 'fill-choropleth-3', 'fill-choropleth-4', 'fill-choropleth-5'] as const
export const SHADE_SWATCHES = ['bg-choropleth-1', 'bg-choropleth-2', 'bg-choropleth-3', 'bg-choropleth-4', 'bg-choropleth-5'] as const

/** A change either way, the largest loss first. */
export const DIVERGING = [
  'fill-amber-600 dark:fill-amber-500',
  'fill-amber-400 dark:fill-amber-600',
  'fill-amber-200 dark:fill-amber-800',
  'fill-choropleth-2',
  'fill-choropleth-4',
  'fill-choropleth-5',
] as const
export const DIVERGING_SWATCHES = [
  'bg-amber-600 dark:bg-amber-500',
  'bg-amber-400 dark:bg-amber-600',
  'bg-amber-200 dark:bg-amber-800',
  'bg-choropleth-2',
  'bg-choropleth-4',
  'bg-choropleth-5',
] as const

/** A place the data has, with nothing to shade: a line that did not run there, a race without a gap. */
export const NOT_SHADED = 'fill-muted-foreground/25'

/** A change that rounds to 0.0 points: neither a gain nor a loss. */
export const NO_CHANGE = 'fill-muted'
export const NO_CHANGE_SWATCH = 'bg-muted border'

/** An annulled round's bar: hatched, so it reads apart from the counted days (Prezență, the front door). */
export const HATCH = 'bg-[repeating-linear-gradient(135deg,hsl(var(--muted-foreground)/0.45)_0_2px,transparent_2px_6px)]'
