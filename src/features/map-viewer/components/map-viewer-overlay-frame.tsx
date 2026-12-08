import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { desktopFitPadding, fitPaddingKey, phoneFitPadding, type FitPadding, type FitRect } from '../map/map-viewer-fit'

/**
 * The full-bleed viewer: the map (or the table) fills the frame, and everything else floats on it in fixed places, the
 * same in both views, so a switch of view never moves a control.
 *
 * - top left: the head (title card; on a phone, a bar across the top, edge to edge, with the options button);
 * - top right, from `md`: the controls, and under them the details, which scroll inside the room left and never cover
 *   the controls;
 * - bottom left: the legend; bottom right, from `md`: the source line, above the map's credits.
 * - `zoom`, the map's zoom buttons: on the right edge, 12 px in. From `md` their bottom is 72 px up (clear of the app's
 *   Feedback button and the map's credits), they move left with the panel as the controls do, and the details stop above
 *   them. Below `md` they sit just above the legend, in one stack with it (no size measured: the server's HTML has them in
 *   place); the legend's own box, which the phone's fit reads, does not hold them.
 *
 * `body` gets the `fitPadding` for the map and the `topClear` under the top cards (where a table starts), measured in the
 * browser, again when the frame or the cards change size. From `md` the padding is the same on every side
 * (`desktopFitPadding`): Romania is centred in the whole frame and the cards float over the corners around it, so no
 * card, the details included, ever refits the map. Below `md` it keeps Romania between the chip and the legend
 * (`phoneFitPadding`).
 *
 * `column` (the Analysis view) moves the head and the controls from the frame's corners onto a centred column's edges,
 * from `md` (`COLUMN_INSET`); the same nodes, so a switch of view keeps the focus on the view switch.
 *
 * `panel`, from `md`: a column the frame's full height on its right side (the settings), over the map. It is not
 * measured, so opening it never refits the map; the controls move left by its width, and the details slot is not shown
 * while it is there (the page puts the details inside the panel), so the two never overlap.
 *
 * Below `md` too the frame is the height the page gives it (the room down to the bottom dock): the chip floats at its
 * top, the legend at its bottom (as tall as its content), and the map fills the room between them, Romania fitted and
 * centred in it (`phoneFitPadding`). No size is measured into the frame's own height, so the server's HTML has it.
 */

export interface MapViewerOverlayLayout {
  /** Undefined until measured (the server's render, and the first in the browser). */
  readonly fitPadding: FitPadding | undefined
  /** From the frame's top to below the top cards, plus a gap. */
  readonly topClear: number
}

export interface MapViewerOverlayFrameProps {
  readonly body: (layout: MapViewerOverlayLayout) => ReactNode
  readonly head: ReactNode
  readonly controls?: ReactNode
  readonly details?: ReactNode
  readonly legend?: ReactNode
  readonly footer?: ReactNode
  /** From `md`, the right-hand panel (hidden below `md`). */
  readonly panel?: ReactNode
  /** The map's zoom buttons (`MapViewerZoomControls`), when the map is shown. */
  readonly zoom?: ReactNode
  /** From `md`, the head and the controls on the edges of a centred column (`COLUMN_INSET`): the Analysis view. */
  readonly column?: boolean
  readonly className?: string
}

const GAP = 12
const MD = '(min-width: 768px)'
/** Before the cards are measured: about a title card's height. */
const TOP_CLEAR_GUESS = 96

const relative = (box: DOMRect, frame: DOMRect): FitRect => ({
  left: box.left - frame.left,
  top: box.top - frame.top,
  right: box.right - frame.left,
  bottom: box.bottom - frame.top,
})

/** The panel's width (`w-90`, 360 px); the controls move left by it and a gap (372 px) while it is open. */
const PANEL_WIDTH = 'w-90'
const RIGHT_OF_PANEL = 'md:right-93'
/**
 * From `md`, the zoom buttons' bottom: 72 px up (the stack's 12 px and this 60 px). The details' column then ends above
 * the buttons (98 px tall: three 32 px buttons and two hairlines in a 1 px border) and a gap: 180 px up.
 */
const ZOOM_LIFT = 'md:mb-15'
const ABOVE_ZOOM = 'bottom-45'

/**
 * `column` (the Analysis view, owner round 11), from `md`: one column 64rem wide (the report's own cap and the width it
 * is drawn for on the server) centred in the frame, the title on its left edge, the controls on its right edge, the
 * page's report below (`COLUMN_BOX` on its scroll box). The column stays at least 1.5rem in from the frame's left and
 * from the room taken on the right (`--column-reserve`: the settings panel from `md`, the details card from `lg`, as the
 * table's padding keeps them); where it no longer fits centred, it moves left, then narrows.
 *
 * `--column-inset` is the column's left edge. Its `%` resolves where it is used, always against the frame's width: the
 * head and the controls are placed on the frame, the scroll box spans it. The report is anchored on the left (no
 * `mx-auto`), so a scrollbar that takes room narrows it on the right and never moves it off the title.
 */
export const COLUMN_INSET = '[--column-inset:max(1.5rem,min((100%_-_64rem)_/_2,100%_-_var(--column-reserve)_-_1.5rem_-_64rem))]'
/** The editorial title block's own 4 px padding taken back: the h1, not the slot, on the column's edge. */
export const HEAD_IN_COLUMN = 'md:left-[calc(var(--column-inset)_-_0.25rem)]'
/** The column's right edge: 64rem from its left edge, or 1.5rem from the reserve where it narrows. */
export const CONTROLS_IN_COLUMN = 'md:right-[max(100%_-_var(--column-inset)_-_64rem,var(--column-reserve)_+_1.5rem)]'
/** The page's scroll box in the column view: its content starts on the column's left edge. */
export const COLUMN_BOX = 'md:pl-(--column-inset) md:pr-[calc(var(--column-reserve)_+_1.5rem)]'

export function MapViewerOverlayFrame({ body, head, controls, details, legend, footer, panel, zoom, column = false, className }: Readonly<MapViewerOverlayFrameProps>) {
  const frameRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<MapViewerOverlayLayout>({ fitPadding: undefined, topClear: TOP_CLEAR_GUESS })

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const cards = [headRef, controlsRef, legendRef, footerRef]
    const measure = () => {
      const frameBox = frame.getBoundingClientRect()
      if (frameBox.width <= 0 || frameBox.height <= 0) return
      const boxes = cards.map((ref) => (ref.current ? relative(ref.current.getBoundingClientRect(), frameBox) : null))
      const [headBox, controlsBox, legendBox] = boxes
      const wide = typeof window.matchMedia === 'function' && window.matchMedia(MD).matches
      const fitPadding = wide ? desktopFitPadding(frameBox.width) : phoneFitPadding({ frame: { width: frameBox.width, height: frameBox.height }, head: headBox, legend: legendBox })
      const top = [headBox, controlsBox].filter((box): box is FitRect => box != null && box.bottom > box.top)
      const topClear = Math.ceil(Math.max(0, ...top.map((box) => box.bottom))) + GAP
      setLayout((previous) => (fitPaddingKey(previous.fitPadding) === fitPaddingKey(fitPadding) && previous.topClear === topClear ? previous : { fitPadding, topClear }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    for (const ref of cards) if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  // The details card under the controls (the panel holds them while it is open): the controls stay above it, on the
  // frame's right, also in the column view.
  const detailsBeside = details != null && !panel
  return (
    <div
      ref={frameRef}
      data-viewer-frame=""
      className={cn(
        'relative w-full overflow-hidden bg-muted/20',
        column && ['[--column-reserve:0px]', COLUMN_INSET, panel && 'md:[--column-reserve:23.25rem]', detailsBeside && 'lg:[--column-reserve:24rem]'],
        className,
      )}
    >
      <div data-slot="body" className="absolute inset-0">
        {body(layout)}
      </div>
      <div
        ref={headRef}
        data-slot="head"
        className={cn('absolute top-0 right-0 left-0 z-20 md:top-3 md:right-auto md:left-3 md:max-w-[min(25rem,calc(50%-1.5rem))]', column && HEAD_IN_COLUMN)}
      >
        {head}
      </div>
      {/* The column is the room the details may take: it lets the map through; only its cards take the pointer. */}
      <div
        data-slot="right"
        className={cn(
          'pointer-events-none absolute top-3 right-3 z-20 hidden max-w-[calc(50%-1.5rem)] flex-col items-end gap-2 md:flex lg:max-w-none',
          zoom ? ABOVE_ZOOM : 'bottom-14',
          column ? !detailsBeside && CONTROLS_IN_COLUMN : panel && RIGHT_OF_PANEL,
        )}
      >
        <div ref={controlsRef} data-slot="controls" className="pointer-events-auto max-w-full shrink-0">
          {controls}
        </div>
        {details && !panel ? (
          <div data-slot="details" className="pointer-events-auto flex min-h-0 w-90 max-w-full flex-col">
            {details}
          </div>
        ) : null}
      </div>
      {panel ? (
        <div data-slot="panel" className={cn('absolute inset-y-0 right-0 z-30 hidden max-w-full md:flex', PANEL_WIDTH)}>
          {panel}
        </div>
      ) : null}
      {/* The bottom row: the legend on the left; the zoom buttons on the right (below `md`, just above the legend). */}
      <div
        data-slot="bottom"
        className={cn(
          'pointer-events-none absolute right-2 bottom-2 left-2 z-10 flex flex-col items-end gap-2 md:right-3 md:bottom-3 md:left-3 md:flex-row-reverse md:items-end md:justify-between',
          zoom && panel && RIGHT_OF_PANEL,
        )}
      >
        {zoom ? (
          <div data-slot="zoom" className={cn('pointer-events-auto mr-1 shrink-0 md:mr-0', ZOOM_LIFT)}>
            {zoom}
          </div>
        ) : null}
        <div ref={legendRef} data-slot="legend" className="pointer-events-auto max-w-[calc(100%-3rem)] self-start md:max-w-72">
          {legend}
        </div>
      </div>
      {/* Above MapLibre's credits, which sit in the bottom-right corner. */}
      <div ref={footerRef} data-slot="footer" className="absolute right-2 bottom-7 z-10 hidden max-w-[calc(50%-1rem)] md:block">
        {footer}
      </div>
    </div>
  )
}
