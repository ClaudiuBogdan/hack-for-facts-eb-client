/**
 * Pages whose main area is at least the window's height: a full-bleed viewer fills the room the page notice leaves
 * (a flex column, `flex-1`), with the footer below the fold. Plain CSS, so the server's HTML has the final sizes.
 */
const FULL_HEIGHT_PATH_PATTERNS = [/^\/maps\/public\/[^/]+\/?$/u]

export function isFullHeightPage(pathname: string): boolean {
  return FULL_HEIGHT_PATH_PATTERNS.some((pattern) => pattern.test(pathname))
}
