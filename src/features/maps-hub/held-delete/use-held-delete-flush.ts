import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { isMapsHubPath } from '../navigation/maps-search'
import { flushHeldDeletes } from './held-delete'

let installed = false

function flushWhenHidden() {
  // The last event a phone reliably gives; the notice's timer is paused while hidden. Undo is lost after a tab switch.
  if (document.visibilityState === 'hidden') flushHeldDeletes()
}

/**
 * Sends held deletes when the page is left: `pagehide`, the tab going hidden, or a route change off the hub's two
 * tabs (`/maps/editor` ⇄ `/maps/datasets` keeps them waiting). Installed once for the app, never removed: the page
 * that held a delete may be gone (the series page moves to the list right after holding) before the hold is sent.
 */
export function useHeldDeleteFlush(): void {
  const router = useRouter()
  useEffect(() => {
    if (installed) return
    installed = true
    window.addEventListener('pagehide', flushHeldDeletes)
    document.addEventListener('visibilitychange', flushWhenHidden)
    router.subscribe('onBeforeNavigate', ({ toLocation }) => {
      if (!isMapsHubPath(toLocation.pathname)) flushHeldDeletes()
    })
  }, [router])
}
