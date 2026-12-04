/**
 * The series band's actions as one segmented bar: the same height, padding and icon size for each, the bar's border
 * around them all. Short visible words fit one row on a phone; each control's accessible name and hover tooltip
 * say the whole action.
 */
export const DETAIL_ACTIONS_CLASS =
  'inline-flex max-w-full items-stretch divide-x divide-input overflow-hidden rounded-md border border-input bg-background shadow-2xs'

/**
 * A segment's visible word: shown wherever the four words fit one row (from a 375px phone), else the bar keeps the
 * icons and each segment's name and tooltip carry the action. Read against the footer strip's own width.
 */
export const DETAIL_ACTION_LABEL_CLASS = 'hidden @min-[19rem]:inline'

export const DETAIL_ACTION_CLASS =
  'h-8 gap-1.5 rounded-none px-2 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-inset [&_svg]:size-3.5 [&_svg]:text-muted-foreground hover:[&_svg]:text-foreground'
