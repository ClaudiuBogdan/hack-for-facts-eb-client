import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas'
import { advancedMapAnalyticsMapsQueryOptions } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'
import { useMapsLangSearch } from '../navigation/maps-search'
import { isUntitledMap } from '../utils/maps-format'
import { TOUCH, VisibilityMark } from './maps-parts'

/** The author's own maps among the ids, in the refusal's order; null until the author's list is read. */
function ownMaps(mapIds: readonly string[], list: readonly AdvancedMapAnalyticsMapSummary[] | undefined): readonly AdvancedMapAnalyticsMapSummary[] | null {
  if (list === undefined) return null
  return mapIds.flatMap((mapId) => {
    const map = list.find((entry) => entry.id === mapId)
    return map ? [map] : []
  })
}

/**
 * A series the server would not delete: a map uses it, in its current version or an older one. The author's own maps
 * (read from their maps list when the dialog opens) are links; other people's are only counted. Until the list
 * answers, the count alone.
 */
export function InUseDialog({
  userId,
  series,
  mapIds,
  onClose,
}: Readonly<{
  userId: string
  series: { readonly id: string; readonly title: string } | null
  mapIds: readonly string[]
  onClose: () => void
}>) {
  const lang = useMapsLangSearch()
  const mapsQuery = useQuery({ ...advancedMapAnalyticsMapsQueryOptions(userId), enabled: series !== null })
  const own = ownMaps(mapIds, mapsQuery.data)
  const count = mapIds.length
  const others = own === null ? 0 : count - own.length
  const title = series?.title ?? ''
  const untitledTitle = t`Untitled map`
  return (
    <Dialog open={series !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        <DialogHeader>
          <DialogTitle>{count === 0 ? t`The series is in use` : plural(count, { one: 'The series is used in # map', other: 'The series is used in # maps' })}</DialogTitle>
          <DialogDescription>{t`“${title}” can't be deleted while a map uses it, in its current version or in an older one.`}</DialogDescription>
        </DialogHeader>
        {own !== null && own.length > 0 ? (
          <ul className="divide-y rounded-md border">
            {own.map((map) => (
              <li key={map.id}>
                <Link
                  to="/maps/editor/$mapId"
                  params={{ mapId: map.id }}
                  search={lang}
                  onClick={onClose}
                  className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="min-w-0 flex-1 truncate">{isUntitledMap(map.title) ? untitledTitle : map.title}</span>
                  <VisibilityMark visibility={map.state} className="shrink-0 text-xs text-muted-foreground" />
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        {others > 0 ? <p className="text-sm text-muted-foreground">{plural(others, { one: 'and in # map of other people', other: 'and in # maps of other people' })}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" className={TOUCH} onClick={onClose}>
            {t`Close`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
