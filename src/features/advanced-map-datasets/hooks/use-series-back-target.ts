import { t } from '@lingui/core/macro'
import { useAdvancedMapAnalyticsMapQuery } from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'

/** Where „‹” leads from the series page, and its words: the full name (tooltip, accessible name) and the short one. */
export interface SeriesBackTarget {
  readonly to: '/maps/datasets' | '/maps/editor/$mapId'
  readonly params?: { readonly mapId: string }
  readonly label: string
  readonly short: string
}

/**
 * Back to the map the page was opened from (`from`, an id from the address: untrusted), when the author can read that
 * map; to the list otherwise, also while the map is read or when it is someone else's.
 */
export function useSeriesBackTarget(from: string | undefined): SeriesBackTarget {
  const map = useAdvancedMapAnalyticsMapQuery(from ?? '', from !== undefined).data
  if (from !== undefined && map !== undefined) {
    const title = map.title.trim() || t`Untitled map`
    return { to: '/maps/editor/$mapId', params: { mapId: from }, label: t`Back to the map “${title}”`, short: title }
  }
  return { to: '/maps/datasets', label: t`Back to Data series`, short: t`Data series` }
}
