import { useState, type KeyboardEvent } from 'react'

const STEPS: Readonly<Record<string, readonly [number, number]>> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }

/** To the mark beside, above or under: by where the cells stand in the table now, whatever rows it has gained or lost. */
function moveInGrid(event: KeyboardEvent<HTMLElement>): void {
  const step = STEPS[event.key]
  if (!step) return
  const cell = event.currentTarget.closest('td, th')
  const row = cell?.parentElement
  if (!cell || !row) return
  const column = Array.prototype.indexOf.call(row.children, cell)
  const target = step[0] === 0 ? row.children[column + step[1]] : (step[0] < 0 ? row.previousElementSibling : row.nextElementSibling)?.children[column]
  const next = target?.querySelector<HTMLElement>('[data-cell]')
  if (!next) return
  event.preventDefault()
  next.focus()
}

/**
 * One tab stop for a table of marks: the arrow keys move between its cells,
 * and Tab leaves the table. The stop is kept by the mark's own key (a month,
 * an institution's year), not by its place: a row added or removed leaves it
 * on the same mark, and a stop whose mark is gone goes back to `first`.
 * Returns the props of the mark with a key.
 */
export function useGridStops(first: string, has: (key: string) => boolean) {
  const [focused, setFocused] = useState<string | null>(null)
  const stop = focused !== null && has(focused) ? focused : first
  return (key: string) => ({ 'data-cell': key, tabIndex: key === stop ? 0 : -1, onFocus: () => setFocused(key), onKeyDown: moveInGrid }) as const
}
