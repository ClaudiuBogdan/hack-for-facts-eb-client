import { t } from '@lingui/core/macro'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/**
 * The public map page's pending frame. The route file (not its lazy part) names it: the router arms its pending timer
 * from the route's own options, before the lazy part has arrived on a first visit. So this module stays small (no
 * viewer code in the route tree).
 */

/** The page's frame: the rest of the page's column, never less than a usable map. */
export const PAGE_FRAME = 'min-h-90 flex-1 md:min-h-130'

/** While a client navigation waits for the map's answer: the page's frame, empty, in the same place and size. */
export function MapViewerPublicPagePending() {
  return (
    <div data-map-viewer-page="" className="flex flex-1 flex-col">
      <div role="status" aria-label={t`Loading…`} className={cn('relative w-full overflow-hidden bg-muted/20', PAGE_FRAME)}>
        {/* On a phone, the loaded page's title bar (`MapViewerTitleCard` in the frame's head): full width, 45 px, the
            title and the options button's 44 px place. From `md`, the title block in the top-left corner. */}
        <div
          data-slot="head"
          className="absolute top-0 right-0 left-0 flex h-[45px] items-center justify-between gap-1 border-b bg-background pr-1 pl-3 md:top-3 md:right-auto md:left-3 md:block md:h-auto md:max-w-[calc(100%-1.5rem)] md:border-0 md:bg-transparent md:p-0"
        >
          <Skeleton className="h-5 max-w-56 flex-1 md:h-7 md:w-64 md:max-w-none" />
          <div className="grid size-11 shrink-0 place-items-center md:hidden">
            <Skeleton className="size-5" />
          </div>
        </div>
      </div>
    </div>
  )
}
