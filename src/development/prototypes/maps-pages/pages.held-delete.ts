import { toast } from 'sonner'

/**
 * Delete with undo (lead's decision 2). The item leaves the list at once and the notice „… a fost ștearsă. Anulează”
 * shows for 8 s; the DELETE request is *held* meanwhile, so „Anulează” needs no restore endpoint. It is sent when:
 *
 * - the notice closes on its own or is dismissed;
 * - the page is left: `pagehide` (tab closed, reload, another site), or a route change away from the maps hub. In the
 *   real build that send is `fetch(…, { method: 'DELETE', keepalive: true })` so it survives the unload.
 *
 * If it is never sent (the browser died), the item simply stays: the safe failure. The holds live here, at module level,
 * not in a page component: the series page's own delete moves to the list at once, and that move must not send it.
 */

const NOTICE_MS = 8000

interface Held {
  readonly send: () => void
  readonly toastId: string | number
}

const held = new Map<string, Held>()

function release(id: string): Held | undefined {
  const item = held.get(id)
  held.delete(id)
  return item
}

/** Sends one held delete now (its notice closed). */
function sendNow(id: string) {
  release(id)?.send()
}

export function holdDelete({ id, notice, send, restore }: { readonly id: string; readonly notice: string; readonly send: () => void; readonly restore: () => void }) {
  if (held.has(id)) return
  const toastId = toast(notice, {
    duration: NOTICE_MS,
    action: {
      label: 'Anulează',
      onClick: () => {
        // Released first: a dismiss that follows the click must not send it.
        release(id)
        restore()
      },
    },
    onAutoClose: () => sendNow(id),
    onDismiss: () => sendNow(id),
  })
  held.set(id, { send, toastId })
}

/** Sends every held delete at once and closes their notices: the page is being left (pagehide, route change). */
export function flushHeldDeletes() {
  for (const id of [...held.keys()]) {
    const item = release(id)
    if (!item) continue
    item.send()
    toast.dismiss(item.toastId)
  }
}
