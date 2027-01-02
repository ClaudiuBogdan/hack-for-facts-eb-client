/** Marks the bar and the heading of the shell. There is one shell on a page. */
export const BAR = 'data-eurostat-bar'
export const HEADING = 'data-eurostat-heading'

const find = (mark: string) => document.querySelector<HTMLElement>(`[${mark}]`)

/** Focuses a part of the result, with the source and the search above it still in view. */
export function showResult(part: HTMLElement | null) {
  part?.focus({ preventScroll: true })
  find(BAR)?.scrollIntoView({ block: 'start' })
}

/** Back to the name of what is on screen, which is then the one read out. */
export const showHeading = () => showResult(find(HEADING))
