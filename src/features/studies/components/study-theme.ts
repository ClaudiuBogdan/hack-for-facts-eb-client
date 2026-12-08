/**
 * Class strings for the Studies surface, in one place so the article, its
 * figures and its sub-pages cannot drift apart (DESIGN.md §Editorial &
 * long-form; the per-surface theme file is the Parliament pattern).
 *
 * Every string is a literal: Tailwind reads this file as text, so a class
 * assembled at runtime would never be generated.
 */

/**
 * What a colour means in a study, everywhere in that study: a map, a bar, a
 * legend swatch and a table key all take the role's classes, never a colour of
 * their own. Each role is one step of the navy choropleth ramp (tuned for both
 * themes) or a neutral, and each is also told apart without colour: by a direct
 * label, by position, or by the mark's shape.
 *
 * - `core`: the city itself (the municipality inside its administrative limit).
 * - `surroundings`: the localities listed around it.
 * - `rest`: the rest of the country; a neutral, so it never competes.
 */
export const STUDY_PLACE_ROLE = {
  core: { fill: 'bg-choropleth-5', svgFill: 'fill-choropleth-5', on: 'text-background', edge: 'border-choropleth-5' },
  surroundings: { fill: 'bg-choropleth-3', svgFill: 'fill-choropleth-3', on: 'text-foreground', edge: 'border-choropleth-3' },
  rest: { fill: 'bg-chart-5', svgFill: 'fill-chart-5', on: 'text-foreground', edge: 'border-chart-5' },
} as const

/**
 * Resident against registered population, and observed against inferred
 * values, are told apart by the mark, never by a second hue: the measured or
 * counted thing is solid, the administrative or deduced one is open.
 *
 * - `resident`: people counted where they live (census, usual residence): a filled mark, a solid line.
 * - `registered`: people by the address in their documents (domiciliu): a hollow mark, a dashed line.
 * - `observed`: a value a source reports: solid.
 * - `inferred`: a value the study deduces: dashed outline, no fill, and the word beside it.
 */
export const STUDY_MARK_ROLE = {
  resident: { mark: 'bg-choropleth-5', line: 'border-t-2 border-solid border-choropleth-5', svgStroke: 'stroke-choropleth-5' },
  registered: {
    mark: 'border-2 border-choropleth-5 bg-background',
    line: 'border-t-2 border-dashed border-choropleth-5',
    svgStroke: 'stroke-choropleth-5 [stroke-dasharray:4_3]',
  },
  observed: { mark: 'bg-foreground', line: 'border-t-2 border-solid border-foreground', svgStroke: 'stroke-foreground' },
  inferred: {
    mark: 'border border-dashed border-foreground bg-transparent',
    line: 'border-t-2 border-dashed border-muted-foreground',
    svgStroke: 'stroke-muted-foreground [stroke-dasharray:2_3]',
  },
} as const

/**
 * The page: one wide container split into a narrow rail and the content. The
 * rail holds what orients (the section link, the chapter list); the content
 * holds prose on the reading measure and figures on the full content width, so
 * a figure's notes sit in the margin beside it. Where the page is narrower than
 * 64rem the rail is simply the first block of the column. Every split is a
 * container query (`@5xl/study:`, `@4xl/content:`), never a viewport
 * breakpoint: the same window gives a different page width with the app
 * sidebar open.
 */
export const STUDY_LAYOUT = {
  /** The page root: the columns below answer to its width, not the window's, because the app sidebar opens and closes beside it. */
  root: 'w-full @container/study',
  page: 'mx-auto w-full max-w-[84rem] px-5 sm:px-8 lg:px-10',
  columns: '@5xl/study:grid @5xl/study:grid-cols-[12rem_minmax(0,1fr)] @5xl/study:gap-x-12 @7xl/study:grid-cols-[13rem_minmax(0,1fr)] @7xl/study:gap-x-16',
  /** The content column: figures answer to its width. */
  content: 'min-w-0 @container/content',
  /** About 68 characters of 18px Inter: the width of every paragraph, list and heading in the prose. */
  measure: 'max-w-[40rem]',
  /** A figure's drawing takes the measure; its notes take what is left of the content column. */
  figureColumns: '@4xl/content:grid @4xl/content:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] @4xl/content:gap-x-10',
} as const

/** The long-form type scale. Large type is the study's own voice; interface text stays at the app's sizes. */
export const STUDY_TYPE = {
  kicker: 'text-sm font-medium text-primary',
  title: 'text-4xl leading-[1.04] font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl',
  pageTitle: 'text-4xl leading-[1.06] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl',
  standfirst: 'text-xl leading-8 text-pretty text-muted-foreground sm:text-2xl sm:leading-9',
  chapterLabel: 'text-sm font-medium text-muted-foreground tabular-nums',
  chapterTitle: 'text-3xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl',
  shellTitle: 'text-2xl leading-tight font-semibold tracking-tight text-balance',
  prose: 'text-lg leading-8 text-pretty',
  subheading: 'text-2xl leading-8 font-semibold tracking-tight text-balance',
  figureTitle: 'text-xl leading-7 font-semibold tracking-tight text-balance',
  note: 'text-sm leading-6 text-pretty',
} as const

/** Rules carry the rhythm: a full-strength rule opens something written, a hairline separates what is not there yet. */
export const STUDY_RULE = {
  strong: 'border-t border-foreground',
  quiet: 'border-t',
} as const

export const STUDY_BADGE = {
  partial: 'inline-flex w-fit items-center rounded-sm bg-status-partial-bg px-1.5 py-0.5 text-xs font-medium text-status-partial-fg',
} as const

export const STUDY_LINK = {
  /** A link inside prose or a note: the navy accent, underlined so it never depends on colour. */
  inline: 'text-primary underline decoration-1 underline-offset-4 hover:decoration-2',
  /** An action beside a figure or at the end of a page. */
  action: 'inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline',
  focus: 'rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden',
} as const
