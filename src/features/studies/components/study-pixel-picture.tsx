import { STUDY_PIXEL_INKS, type PixelPalette } from './study-theme'

/** One rectangle per run of `ink` in a row, as one path. */
function inkPath(rows: readonly string[], ink: string): string {
  const parts: string[] = []
  rows.forEach((row, y) => {
    let start = -1
    for (let x = 0; x <= row.length; x += 1) {
      const filled = row[x] === ink
      if (filled && start < 0) start = x
      if (!filled && start >= 0) {
        parts.push(`M${start} ${y}h${x - start}v1h-${x - start}z`)
        start = -1
      }
    }
  })
  return parts.join('')
}

type InkPaths = readonly (readonly [ink: string, d: string])[]

const cache = new WeakMap<PixelPalette, WeakMap<readonly string[], InkPaths>>()

/** The drawing's paths, computed once per drawing and palette: the same rows are drawn in the contents, the reading bar and the opener. */
function pathsOf(rows: readonly string[], palette: PixelPalette): InkPaths {
  let byRows = cache.get(palette)
  if (!byRows) {
    byRows = new WeakMap()
    cache.set(palette, byRows)
  }
  const cached = byRows.get(rows)
  if (cached) return cached
  const computed = Object.keys(palette).flatMap((ink) => {
    const d = inkPath(rows, ink)
    return d ? [[ink, d] as const] : []
  })
  byRows.set(rows, computed)
  return computed
}

/**
 * A small pixel drawing given as rows of characters, one character per cell:
 * `.` is empty, any other character is an ink the palette maps to a fill class.
 * Each ink is one path (a run of cells is one rectangle), so a 32×16 drawing
 * is a handful of elements however often the page repeats it.
 *
 * Pixel drawings in a study are decoration and wayfinding, never data: nothing
 * in one is a count, a bar or an axis. Every one is `aria-hidden`.
 */
export function StudyPixelPicture({
  rows,
  palette = STUDY_PIXEL_INKS,
  className = '',
}: {
  readonly rows: readonly string[]
  readonly palette?: PixelPalette
  readonly className?: string
}) {
  const width = rows[0]?.length ?? 0
  return (
    <svg viewBox={`0 0 ${width} ${rows.length}`} shapeRendering="crispEdges" aria-hidden="true" focusable="false" className={`block shrink-0 ${className}`}>
      {pathsOf(rows, palette).map(([ink, d]) => (
        <path key={ink} d={d} className={palette[ink]} />
      ))}
    </svg>
  )
}
