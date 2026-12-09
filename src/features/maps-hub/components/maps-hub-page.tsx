import { t } from '@lingui/core/macro'
import { useAuth, useOptionalUser } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { MapsSignInScene } from '@/features/advanced-map-analytics/components/maps-sign-in-scene'
import { useInUseNotice } from '../data/in-use-notice'
import { useHeldDeleteFlush } from '../held-delete/use-held-delete-flush'
import { InUseDialog } from './in-use-dialog'
import { HUB_WRAP, MapsHubHead, type HubTabName } from './maps-hub-head'
import { DotLoader } from './maps-parts'
import { MapsTab } from './maps-tab'
import { SeriesTab } from './series-tab'

/**
 * The hub: `/maps/editor` and `/maps/datasets` render this one page, and the path is the tab. The head works in every
 * state; the list below it waits for the account. A series delete the server refuses (a map uses it) opens the
 * in-use dialog here, on either tab: the refusal can arrive after the page that held the delete is gone.
 */
export function MapsHubPage({ tab }: Readonly<{ tab: HubTabName }>) {
  useHeldDeleteFlush()
  const { isLoaded, isSignedIn } = useAuth()
  const user = useOptionalUser()
  const inUse = useInUseNotice()

  if (isLoaded && !isSignedIn)
    return tab === 'maps' ? (
      <MapsSignInScene title={t`Sign in to make your own maps`} lede={t`The maps you make stay private until you choose to publish them.`} />
    ) : (
      <MapsSignInScene
        title={t`Sign in to add your own data`}
        lede={t`Upload your own figures by locality and draw them on a map. They stay private until you choose to publish them.`}
      />
    )

  return (
    <div className="min-h-dvh pb-16">
      <MapsHubHead tab={tab} />
      <div className={cn(HUB_WRAP, 'pt-4')}>
        {user === null ? (
          <DotLoader label={tab === 'maps' ? t`Loading maps` : t`Loading your series`} />
        ) : tab === 'maps' ? (
          <MapsTab userId={user.id} />
        ) : (
          <SeriesTab userId={user.id} />
        )}
      </div>
      {user !== null ? <InUseDialog userId={user.id} series={inUse.notice?.series ?? null} mapIds={inUse.notice?.mapIds ?? []} onClose={inUse.clear} /> : null}
    </div>
  )
}
