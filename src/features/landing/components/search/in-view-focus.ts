/**
 * The landing hero's extra condition on its mount-time focus (`autoFocusInView`), kept apart from the focus policy
 * every caller of the search shares (`autoFocus`, the narrow viewport, focus nobody has claimed).
 *
 * The hero's field sits about 370px down the page. On a short desktop window that is below the fold, and a plain
 * `focus()` scrolls to whatever it focuses — measured on the live site, `scrollY` went from 0 to 220 once the page
 * hydrated, after the reader had started looking at the top of it. So the hero takes the focus only where the field
 * is already wholly on screen, and even then without scrolling (`preventScroll`).
 *
 * The whole box, not any part of it: a caret in a field cut off at the bottom edge is a focus the reader cannot see.
 */
export function isInViewport(element: Element): boolean {
  const view = element.ownerDocument.defaultView
  if (!view) return false
  const { top, bottom, left, right } = element.getBoundingClientRect()
  return top >= 0 && left >= 0 && bottom <= view.innerHeight && right <= view.innerWidth
}
