import { t } from '@lingui/core/macro'
import { useAuth, useOptionalUser } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { MapsSignInScene } from '@/features/advanced-map-analytics/components/maps-sign-in-scene'
import { useHeldDeleteFlush } from '../held-delete/use-held-delete-flush'
import { HUB_WRAP, MapsHubHead, type HubTabName } from './maps-hub-head'
import { DotLoader } from './maps-parts'
import { MapsTab } from './maps-tab'

/**
 * The hub: `/maps/editor` and `/maps/datasets` render this one page, and the path is the tab. The head works in every
 * state; the list below it waits for the account.
 */
export function MapsHubPage({ tab }: Readonly<{ tab: HubTabName }>) {
  useHeldDeleteFlush()
  const { isLoaded, isSignedIn } = useAuth()
  const user = useOptionalUser()

  if (tab === 'maps' && isLoaded && !isSignedIn)
    return <MapsSignInScene title={t`Sign in to make your own maps`} lede={t`The maps you make stay private until you choose to publish them.`} />

  return (
    <div className="pb-16">
      <MapsHubHead tab={tab} />
      <div className={cn(HUB_WRAP, 'pt-4')}>
        {/* The data series tab brings its own list. */}
        {tab === 'maps' ? user === null ? <DotLoader label={t`Loading maps`} /> : <MapsTab userId={user.id} /> : null}
      </div>
    </div>
  )
}
