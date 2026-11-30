/**
 * The room an analysis page's question headline stands in (companies'
 * analytics, procurement's): a height of its own, so the controls, the
 * pinned bar and the answer stay where they are as filters come and go —
 * two lines of the 48 px step on a wide frame, three of the 32 px step on a
 * phone. The type steps down by the sentence's length to fit that room, and
 * every step is a share of the frame's width (`cqi`, capped), so a line
 * holds as many letters at any width — about 40 at the largest step, the
 * face being some 0.43 em a letter. The headline stands at the room's foot,
 * on its controls; a sentence past every step (some 200 letters) grows the
 * room, never clips.
 *
 * The room's parent is the `@container` the `cqi` steps read.
 */
export const HEADLINE_ROOM = 'flex flex-col justify-end min-h-[min(6.12rem,24.5cqi)] sm:min-h-[min(6.12rem,8.98cqi)]'

/** The headline's type step for a sentence of `length` letters, on a phone and from `sm`. */
export function headlineSize(length: number): string {
  const phone = length <= 34 ? 'text-[length:min(2.5rem,10cqi)]' : length <= 66 ? 'text-[length:min(2rem,8cqi)]' : 'text-[length:min(1.5rem,6cqi)]'
  const wide = length <= 36 ? 'sm:text-[length:min(3.75rem,5.5cqi)]' : length <= 76 ? 'sm:text-[length:min(3rem,4.4cqi)]' : length <= 100 ? 'sm:text-[length:min(2.5rem,3.67cqi)]' : 'sm:text-[length:min(2rem,2.93cqi)]'
  return `${phone} ${wide}`
}
