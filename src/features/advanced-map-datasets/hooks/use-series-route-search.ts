import { useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { usePublicMapViewportUrlSync } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport'
import type { SeriesPageSearch } from '@/features/maps-hub/navigation/maps-search'
import type { SeriesPageViewport } from '../components/series-page'

type SearchUpdater = (previousSearch: Record<string, unknown>) => Record<string, unknown>

/**
 * The series page's address on its two routes: a patch of its keys, and the map preview's viewport. Each change
 * replaces the address in place (no history entry, no scroll), every other key kept.
 */
export function useSeriesRouteSearch(search: Record<string, unknown>): {
  readonly onSearch: (patch: Partial<SeriesPageSearch>) => void
  readonly viewport: SeriesPageViewport
} {
  const navigate = useNavigate()
  const update = useCallback(
    (updater: SearchUpdater) => {
      void navigate({ to: '.', search: updater, replace: true, resetScroll: false })
    },
    [navigate],
  )
  const onSearch = useCallback((patch: Partial<SeriesPageSearch>) => update((previousSearch) => ({ ...previousSearch, ...patch })), [update])
  const viewport = usePublicMapViewportUrlSync({ rawSearch: search, updatePublicMapSearch: update })
  return { onSearch, viewport }
}
