import { t } from '@lingui/core/macro'
import { MapsFailedScene, MapsMissingScene } from '@/features/advanced-map-analytics/components/maps-state-scenes'

const reloadPage = () => window.location.reload()

/**
 * A public map that cannot be shown, as the site's own 404 and error pages. The API answers 404 alike for an unknown
 * map and for one that is no longer public; any other failure gets a generic sentence and a retry (`onRetry`, else a
 * reload), never the transport's own message. Its own module, so the route's not-found and the viewer's page show it
 * without the old public view's code (which still imports it from here).
 */
export function MapAnalyticsPublicMapUnavailable({ isNotFound, onRetry }: Readonly<{ isNotFound: boolean; onRetry?: () => void }>) {
  if (isNotFound) {
    return (
      <MapsMissingScene
        title={t`This map isn't public (or no longer is)`}
        lede={t`Its author may have made it private or deleted it, or the link may have a typo.`}
      />
    )
  }
  return <MapsFailedScene title={t`We couldn't load the map`} onRetry={onRetry ?? reloadPage} />
}
