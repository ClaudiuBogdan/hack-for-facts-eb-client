import { useEffect, useState } from 'react'
import { quietImport } from '@/lib/quiet-chunk-load'
import { APP_TOASTER_PROPS } from './app-toaster'

export function DeferredToaster() {
  const [sonner, setSonner] = useState<typeof import('sonner')>()
  useEffect(() => {
    void quietImport(() => import('sonner'))
      .then(setSonner)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    // Sonner subscribes in its own effect, which runs before this parent's. Re-publish active
    // messages sent before then, including those from lazy pages, with their original ids.
    if (!sonner) return
    for (const message of sonner.toast.getToasts()) {
      if ('title' in message) sonner.toast.message(message.title, message)
    }
  }, [sonner])

  // An explicit direction saves a whole-page style recalc in Sonner on every render.
  return sonner ? <sonner.Toaster {...APP_TOASTER_PROPS} dir="ltr" /> : null
}
