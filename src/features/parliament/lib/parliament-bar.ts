/**
 * The section bar's size, for what pins or scrolls to a place under it (step 2's lists: a pinned toolbar, an anchor
 * the page scrolls to). The bar is the hubs' pinned bar: a 48px row (`h-12` links) and its 1px rule.
 */
export const PARLIAMENT_BAR_HEIGHT_PX = 49

/** `top` for something pinned right under the bar. Tailwind reads the class from this file, so keep it literal. */
export const PARLIAMENT_UNDER_BAR_TOP_CLASS = 'top-[49px]'

/** `scroll-margin-top` for an anchor the page scrolls to: the bar's height and a little air (4rem). */
export const PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS = 'scroll-mt-16'
