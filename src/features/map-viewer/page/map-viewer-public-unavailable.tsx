import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * A public map that cannot be shown. The API answers 404 alike for an unknown map and for one that is no longer
 * public; any other failure gets a generic sentence, never the transport's own message. Its own module, so the route's
 * not-found and the viewer's page show it without the old public view's code (which still imports it from here).
 */
export function MapAnalyticsPublicMapUnavailable({ isNotFound }: Readonly<{ isNotFound: boolean }>) {
  return (
    <div className="container mx-auto py-8">
      <Card>
        <CardHeader>
          <CardTitle>{t`Public map unavailable`}</CardTitle>
          <CardDescription>{isNotFound ? t`This map does not exist or is no longer public.` : t`The map could not be loaded. Try again later.`}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" size="sm">
            <Link to="/">{t`Go to homepage`}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
