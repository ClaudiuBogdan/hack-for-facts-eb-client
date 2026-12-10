import { useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useAdvancedMapAnalyticsSnapshotsQuery } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'
import type { AdvancedMapAnalyticsSnapshot, AdvancedMapAnalyticsVisibility } from '@/features/advanced-map-analytics/api/schemas'
import { Dot, DotLoader, TOUCH, When } from './maps-parts'
import type { MapItem } from './map-row'

const VERSIONS_PAGE = 20

function visibilityWords(visibility: AdvancedMapAnalyticsVisibility): string {
  return visibility === 'public' ? t`Public` : t`Private`
}

/**
 * „Copie din altă versiune”: the map's saved versions, newest first, with what tells them apart (when, how many
 * series, who could see it). „Copiază” opens a new private map from that version; the map itself stays as it is.
 */
export function MapVersionsDialog({
  map,
  onClose,
  onCopy,
}: Readonly<{ map: MapItem | null; onClose: () => void; onCopy: (map: MapItem, snapshot: AdvancedMapAnalyticsSnapshot) => void }>) {
  const [pages, setPages] = useState(1)
  const close = () => {
    setPages(1)
    onClose()
  }
  const title = map?.title ?? ''
  const versions = map?.versions ?? ''
  return (
    <Dialog open={map !== null} onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent className="sm:max-w-lg" hideCloseButton>
        <DialogHeader>
          <DialogTitle>{t`Copy from another version`}</DialogTitle>
          <DialogDescription>{t`“${title}” · ${versions}. The copy is a new, private map; the current map stays as it is.`}</DialogDescription>
        </DialogHeader>
        {map ? (
          <ul className="-mx-2 max-h-80 divide-y overflow-y-auto">
            {Array.from({ length: pages }, (_, index) => (
              <VersionsPage
                key={index}
                map={map}
                page={index + 1}
                last={index + 1 === pages}
                onMore={() => setPages(pages + 1)}
                onCopy={(snapshot) => {
                  close()
                  onCopy(map, snapshot)
                }}
              />
            ))}
          </ul>
        ) : null}
        <DialogFooter>
          <Button variant="ghost" className={TOUCH} onClick={close}>
            {t`Cancel`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** One page of twenty versions; the last page shown offers the next. */
function VersionsPage({
  map,
  page,
  last,
  onMore,
  onCopy,
}: Readonly<{ map: MapItem; page: number; last: boolean; onMore: () => void; onCopy: (snapshot: AdvancedMapAnalyticsSnapshot) => void }>) {
  const query = useAdvancedMapAnalyticsSnapshotsQuery(map.id, page, VERSIONS_PAGE)

  if (query.isPending) {
    return (
      <li>
        <DotLoader label={t`Loading the versions`} className="py-8" />
      </li>
    )
  }
  if (query.isError) {
    return (
      <li role="alert" className="flex flex-col items-center gap-2 px-2 py-6 text-center text-sm">
        <p>{t`We couldn't load the versions.`}</p>
        <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => void query.refetch()}>
          {t`Try again`}
        </Button>
      </li>
    )
  }

  const { snapshots, total, hasNextPage } = query.data
  const first = (page - 1) * VERSIONS_PAGE
  const more = Math.min(VERSIONS_PAGE, total - first - snapshots.length)
  return (
    <>
      {snapshots.map((snapshot, index) => {
        const number = total - first - index
        const series = snapshot.config.series.length
        return (
          <li key={snapshot.snapshotId} className="flex items-center gap-3 px-2 py-2">
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">
                {t`Version ${number}`}
                {snapshot.snapshotId === map.lastSnapshotId ? <span className="font-normal text-muted-foreground"> · {t`the current one`}</span> : null}
              </p>
              <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                <When iso={snapshot.createdAt} />
                <Dot />
                {plural(series, { one: '# series', other: '# series' })}
                <Dot />
                {visibilityWords(snapshot.stateAtSave)}
              </p>
            </div>
            <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={() => onCopy(snapshot)}>
              {t`Copy`}
            </Button>
          </li>
        )
      })}
      {last && hasNextPage && more > 0 ? (
        <li className="flex justify-center px-2 py-2">
          <Button variant="ghost" size="sm" className="h-11 sm:h-8" onClick={onMore}>
            {t`Show ${more} more`}
          </Button>
        </li>
      ) : null}
    </>
  )
}
