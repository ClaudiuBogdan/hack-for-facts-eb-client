import { toast } from 'sonner'
import { t } from '@lingui/core/macro'
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api'
import type { AdvancedMapAnalyticsVisibility } from '@/features/advanced-map-analytics/api/schemas'
import { findPrivateSeriesInMap } from './map-publish-check'

function quoted(title: string): string {
  return t`“${title}”`
}

/** The server refused to publish: say why, naming the author's private series when the saved version has some. */
async function sayPublishRefused(map: { readonly id: string; readonly lastSnapshotId: string | null }, onOpenSeries: (datasetId: string) => void) {
  const named = map.lastSnapshotId === null ? [] : await findPrivateSeriesInMap({ mapId: map.id, lastSnapshotId: map.lastSnapshotId }).catch(() => [])
  if (named.length === 0) {
    toast.error(t`The map can't be published: it uses a data series that isn't public or is no longer available.`)
    return
  }
  const series = quoted(named[0].title)
  const names = named.map((entry) => quoted(entry.title)).join(', ')
  const message =
    named.length === 1
      ? t`The map can't be public: the series ${series} is private. Make it unlisted or public, then publish the map.`
      : t`The map can't be public: the series ${names} are private. Make them unlisted or public, then publish the map.`
  toast.error(message, { action: { label: t`Open the series`, onClick: () => onOpenSeries(named[0].id) } })
}

/**
 * A map's change of who sees it that failed, in words, never the API's message (the hub and the map editor, after the
 * PATCH): an account that may not publish (403), a publish refused for the map's series (400 `InvalidInputError`), or
 * any other failure.
 */
export async function sayVisibilityRefused({
  error,
  state,
  map,
  onOpenSeries,
}: {
  readonly error: unknown
  readonly state: AdvancedMapAnalyticsVisibility
  readonly map: { readonly id: string; readonly lastSnapshotId: string | null }
  readonly onOpenSeries: (datasetId: string) => void
}): Promise<void> {
  const publishing = state === 'public' && error instanceof AdvancedMapAnalyticsApiError
  if (publishing && error.status === 403) toast.error(t`Your account can't publish maps.`)
  else if (publishing && error.status === 400 && error.type === 'InvalidInputError') await sayPublishRefused(map, onOpenSeries)
  else toast.error(t`The visibility wasn't changed. Try again.`)
}
