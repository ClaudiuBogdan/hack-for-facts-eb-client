import { CHAPTER_PICTURES } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/article/chapter-pictures'
/**
 * The chapter vignettes of direction „Carte": one small pixel drawing per
 * chapter, original, drawn here as a 32×16 grid. They are decoration and
 * wayfinding (the same drawing marks a chapter in the contents, at its opener
 * and in the reading bar), never data: no axis, no count, nothing to read a
 * value from. Every one is `aria-hidden`.
 *
 * Three inks, all theme tokens, so both themes come for free:
 * `#` the text colour, `+` the muted text colour, `-` the border colour.
 *
 * Redrawn 8 December 2026 (owner picked prototype `chapter-art?v=actual-v2`).
 * The rules every picture holds, so the eight read as one set:
 * - Objects end on row 13, the ground is row 14 across the whole width, row 15
 *   stays empty. Chapter 8 used to float without a ground and chapter 6 stood
 *   on row 13; both now sit on the shared line.
 * - One scale: a storey is two rows (a window every second row), a small house
 *   is 7 wide and 6 tall, a block of flats 7 wide and 9 tall, a tower 13 tall.
 *   People are the one exception: they are drawn as pictograms, 7 and 5 rows
 *   tall, because a figure smaller than that stops reading as a figure.
 * - One margin: nothing touches the left or right edge, and neighbouring
 *   objects keep at least one empty column between them.
 * - The solid ink (`#`) is the subject; the muted ink (`+`) is a roof, a
 *   far thing, the periphery or a limit; the border ink (`-`) is only the
 *   ground and smoke. Windows are single cells cut out of a wall.
 * - Decoration, never data: nothing is a count, a bar or an axis. The towers
 *   of chapter 2 step back and overlap so the skyline does not read as bars.
 */
const INK = {
  '#': 'fill-foreground',
  '+': 'fill-muted-foreground',
  '-': 'fill-border',
} as const

type Ink = keyof typeof INK

const COLUMNS = 32
const ROWS = 16

/** The production drawings, so the prototype draws what the article draws (nine chapters since 8 December 2026). */
const DRAWINGS = CHAPTER_PICTURES

type DrawingId = keyof typeof DRAWINGS

interface Run {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly ink: Ink
}

function isInk(cell: string | undefined): cell is Ink {
  return cell === '#' || cell === '+' || cell === '-'
}

/** One rect per run of the same ink in a row, so a drawing is a few dozen rects, not five hundred. */
function toRuns(rows: readonly string[]): readonly Run[] {
  const runs: Run[] = []
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const cell = row[x]
      if (!isInk(cell)) {
        x += 1
        continue
      }
      let end = x + 1
      while (row[end] === cell) end += 1
      runs.push({ x, y, width: end - x, ink: cell })
      x = end
    }
  })
  return runs
}

function isDrawingId(id: string): id is DrawingId {
  return id in DRAWINGS
}

/**
 * Sizes are whole multiples of the 32×16 grid, so every cell lands on whole
 * pixels and stays sharp: 2, 3, 6 and 8 pixels a cell.
 */
const SIZE = {
  xs: 'h-8 w-16',
  sm: 'h-12 w-24',
  lg: 'h-24 w-48',
  xl: 'h-32 w-64',
} as const

export function CarteVignette({ chapterId, size, className = '' }: { readonly chapterId: string; readonly size: keyof typeof SIZE; readonly className?: string }) {
  if (!isDrawingId(chapterId)) return null
  return (
    <svg viewBox={`0 0 ${COLUMNS} ${ROWS}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false" className={`block shrink-0 ${SIZE[size]} ${className}`}>
      {toRuns(DRAWINGS[chapterId]).map((run) => (
        <rect key={`${run.x}-${run.y}`} x={run.x} y={run.y} width={run.width} height={1} className={INK[run.ink]} />
      ))}
    </svg>
  )
}
