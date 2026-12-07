import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { desktopFitPadding, fitPaddingKey, phoneFitPadding, phoneFrameMaxHeight, type FitPadding, type FitRect } from '../map/map-viewer-fit'

/**
 * The full-bleed viewer: the map (or the table) fills the frame, and everything else floats on it in fixed places, the
 * same in both views, so a switch of view never moves a control.
 *
 * - top left: the head (title card; on a phone, the title chip with the options button);
 * - top right, from `md`: the controls, and under them the details, which scroll inside the room left and never cover
 *   the controls;
 * - bottom left: the legend; bottom right, from `md`: the source line, above the map's credits.
 *
 * `body` gets the `fitPadding` for the map and the `topClear` under the top cards (where a table starts), measured in the
 * browser, again when the frame or the cards change size. From `md` the padding is the same on every side
 * (`desktopFitPadding`): Romania is centred in the whole frame and the cards float over the corners around it, so no
 * card, the details included, ever refits the map. Below `md` it keeps Romania between the chip and the legend
 * (`phoneFitPadding`).
 *
 * `panel`, from `md`: a column the frame's full height on its right side (the settings), over the map. It is not
 * measured, so opening it never refits the map; the controls move left by its width, and the details slot is not shown
 * while it is there (the page puts the details inside the panel), so the two never overlap.
 *
 * With `phoneFitsContent`, below `md` the frame is no taller than Romania at its width plus the chip and the legend
 * (`phoneFrameMaxHeight`), so no empty band of map is left under Romania. Until measured, the page's own estimate (a
 * class) holds.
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
  readonly phoneFitsContent?: boolean
  readonly className?: string
}

const GAP = 12
const MD = '(min-width: 768px)'
/** Before the cards are measured: about a title card's height. */
const TOP_CLEAR_GUESS = 96

const relative = (box: DOMRect, frame: DOMRect): FitRect => ({ left: box.left - frame.left, top: box.top - frame.top, right: box.right - frame.left, bottom: box.bottom - frame.top })

const heightOf = (box: FitRect | null | undefined) => (box ? Math.max(0, box.bottom - box.top) : 0)

/** The panel's width (`w-90`, 360 px); the controls move left by it and a gap (372 px) while it is open. */
const PANEL_WIDTH = 'w-90'
const RIGHT_OF_PANEL = 'md:right-93'

export function MapViewerOverlayFrame({ body, head, controls, details, legend, footer, panel, phoneFitsContent = false, className }: Readonly<MapViewerOverlayFrameProps>) {
  const frameRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<MapViewerOverlayLayout>({ fitPadding: undefined, topClear: TOP_CLEAR_GUESS })
  const [phoneMaxHeight, setPhoneMaxHeight] = useState<number | undefined>(undefined)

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
      const fitPadding = wide
        ? desktopFitPadding(frameBox.width)
        : phoneFitPadding({ frame: { width: frameBox.width, height: frameBox.height }, head: headBox, legend: legendBox })
      const phone = phoneFitsContent && !wide
      setPhoneMaxHeight(phone ? phoneFrameMaxHeight({ width: frameBox.width, headHeight: heightOf(headBox), legendHeight: heightOf(legendBox) }) : undefined)
      const top = [headBox, controlsBox].filter((box): box is FitRect => box != null && box.bottom > box.top)
      const topClear = Math.ceil(Math.max(0, ...top.map((box) => box.bottom))) + GAP
      setLayout((previous) =>
        fitPaddingKey(previous.fitPadding) === fitPaddingKey(fitPadding) && previous.topClear === topClear ? previous : { fitPadding, topClear },
      )
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    for (const ref of cards) if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [phoneFitsContent])

  return (
    <div
      ref={frameRef}
      data-viewer-frame=""
      className={cn('relative w-full overflow-hidden bg-muted/20', className)}
      style={phoneMaxHeight === undefined ? undefined : { maxHeight: phoneMaxHeight }}
    >
      <div data-slot="body" className="absolute inset-0">
        {body(layout)}
      </div>
      <div ref={headRef} data-slot="head" className="absolute top-2 left-2 z-20 max-w-[calc(100%-1rem)] md:top-3 md:left-3 md:max-w-[min(25rem,calc(50%-1.5rem))]">
        {head}
      </div>
      {/* The column is the room the details may take: it lets the map through; only its cards take the pointer. */}
      <div
        data-slot="right"
        className={cn(
          'pointer-events-none absolute top-3 right-3 bottom-14 z-20 hidden max-w-[calc(50%-1.5rem)] flex-col items-end gap-2 md:flex lg:max-w-none',
          panel && RIGHT_OF_PANEL,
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
      <div ref={legendRef} data-slot="legend" className="absolute bottom-2 left-2 z-10 max-w-[calc(100%-4rem)] md:bottom-3 md:left-3 md:max-w-72">
        {legend}
      </div>
      {/* Above MapLibre's credits, which sit in the bottom-right corner. */}
      <div ref={footerRef} data-slot="footer" className="absolute right-2 bottom-7 z-10 hidden max-w-[calc(50%-1rem)] md:block">
        {footer}
      </div>
    </div>
  )
}
