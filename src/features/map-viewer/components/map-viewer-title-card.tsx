import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { MapViewerDescriptionLine } from './map-viewer-description'
import { EDITORIAL_SCRIM_GUESS_BLOCK, EDITORIAL_TEXT_HALO, editorialScrim, editorialScrimSize, type ScrimBlock } from './map-viewer-scrim'

/**
 * The map's title block, floating on the map's top-left corner (`MapViewerOverlayFrame`'s head), in two looks for the
 * owner to choose from:
 *
 * - `refined`: a card at most 400 px wide (rounded-xl, the page's ground at 95 %, a hairline border, a small shadow):
 *   the title (text-lg, two lines at most), the description on one line with „More", and a small meta line (period and
 *   unit) when the map has one.
 * - `editorial` (the owner's choice, round 4): no box; the title (text-xl) and the description sit on the map over a
 *   scrim that follows the text block (`editorialScrim`, measured in the browser, again on a resize). `strong` (the
 *   default, Live fix 5, lightened by the owner) is the page's ground at 75 %, flat over the text, fading to nothing in
 *   eased masks across the 40 px to its right and the 28 px under it: no visible edge; the title and the description
 *   carry a soft halo in the page's colour (`EDITORIAL_TEXT_HALO`). `soft` is round 3's diagonal 95 → 70 → 0. The scrim is
 *   out of flow and takes no pointer, so the block the frame measures for the fit padding is the text alone, and the
 *   map under the fade stays usable.
 *
 * On a phone both are the same bar across the frame's top, edge to edge (owner, round 9): the page's ground with a
 * bottom border, the title on one line and the options button (a 44 px target).
 * The title is the page's h1. The description never wraps: it is cut with an ellipsis.
 */

export type MapViewerTitleLook = 'refined' | 'editorial'
export type MapViewerScrimStrength = 'strong' | 'soft'

/** `soft`: round 3's diagonal, kept for comparison. `strong` is a flat ground under two masks (`editorialScrim`). */
const SOFT_SCRIM = 'bg-linear-to-br from-background/95 via-background/70 to-transparent'

export interface MapViewerTitleCardProps {
  readonly look: MapViewerTitleLook
  /**
   * The editorial scrim's stops; `strong` by default. `none` over anything but the map (the table view): the scrim fades
   * past the text block and would wash out what sits under it, such as the table's own controls.
   */
  readonly scrim?: MapViewerScrimStrength | 'none'
  readonly title: string
  readonly description: string
  /** „2025 · RON" (`mapViewerTitleMeta`); the refined card only, and only when there is one. */
  readonly meta?: string
  readonly onMore: (opener: HTMLElement) => void
  readonly onOptions: (opener: HTMLElement) => void
  /** Under the description (a values-failed mark). */
  readonly children?: ReactNode
}

function scrimStyle(block: ScrimBlock, scrim: MapViewerScrimStrength): CSSProperties {
  if (scrim === 'soft') return editorialScrimSize(block)
  const { width, height, maskImage } = editorialScrim(block)
  // The two masks multiplied: the ground stays where both are opaque, over the text, and fades where either fades.
  return { width, height, maskImage, WebkitMaskImage: maskImage, maskComposite: 'intersect', WebkitMaskComposite: 'source-in', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }
}

export function MapViewerTitleCard({ look, scrim = 'strong', title, description, meta, onMore, onOptions, children }: Readonly<MapViewerTitleCardProps>) {
  const editorial = look === 'editorial'
  const blockRef = useRef<HTMLDivElement>(null)
  const [block, setBlock] = useState<ScrimBlock>(EDITORIAL_SCRIM_GUESS_BLOCK)

  useEffect(() => {
    const block = blockRef.current
    if (!editorial || !block) return
    const measure = () => {
      const box = block.getBoundingClientRect()
      if (box.width <= 0 || box.height <= 0) return
      const next = { width: Math.ceil(box.width), height: Math.ceil(box.height) }
      setBlock((previous) => (previous.width === next.width && previous.height === next.height ? previous : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(block)
    return () => observer.disconnect()
  }, [editorial])

  return (
    <div
      ref={blockRef}
      data-title-look={look}
      className={cn(
        // The phone's bar across the frame's top, opaque, edge to edge.
        'relative flex items-center gap-1 border-b bg-background pr-1 pl-3 md:block md:w-max md:max-w-full',
        editorial
          ? 'md:border-0 md:bg-transparent md:p-1'
          : 'md:rounded-xl md:border md:border-border/60 md:bg-background/95 md:px-4 md:py-3 md:shadow-sm md:backdrop-blur',
      )}
    >
      {editorial && scrim !== 'none' ? (
        <div
          aria-hidden="true"
          data-title-scrim=""
          data-scrim-strength={scrim}
          className={cn('pointer-events-none absolute -top-3 -left-3 -z-10 hidden md:block', scrim === 'soft' ? SOFT_SCRIM : 'bg-background/75')}
          style={scrimStyle(block, scrim)}
        />
      ) : null}
      {title ? (
        <h1
          className={cn(
            'min-w-0 flex-1 truncate text-sm font-semibold tracking-tight md:line-clamp-2 md:leading-snug md:whitespace-normal',
            editorial ? cn('md:text-xl', EDITORIAL_TEXT_HALO) : 'md:text-lg',
          )}
        >
          {title}
        </h1>
      ) : (
        <Skeleton className="h-5 w-40 max-w-full md:h-6 md:w-56" />
      )}
      {description ? <MapViewerDescriptionLine markdown={description} onMore={onMore} className={cn('mt-1 hidden md:flex', editorial && EDITORIAL_TEXT_HALO)} /> : null}
      {!editorial && meta ? <p className="mt-1.5 hidden text-xs text-muted-foreground tabular-nums md:block">{meta}</p> : null}
      {children}
      <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 md:hidden" aria-label={t`Options`} onClick={(event) => onOptions(event.currentTarget)}>
        <SlidersHorizontal className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}
