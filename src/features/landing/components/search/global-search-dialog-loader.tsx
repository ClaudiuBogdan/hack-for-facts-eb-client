import { useEffect, useSyncExternalStore } from 'react'
import { quietImport } from '@/lib/quiet-chunk-load'
import type { GlobalSearchDialog } from './global-search-dialog'

/**
 * `GlobalSearchDialog` for the app shell (the phone dock), which draws it on every page: its code — the dialog, the
 * landing's plain field and what the combobox needs to arrive — is fetched when the page is idle, not with the shell.
 * Once fetched it is drawn at once, so a tap on „Căutare" opens it within the tap and the field's focus raises the
 * phone's keyboard. A tap before it has arrived opens it when it does; if it cannot arrive, the search closes and the
 * next tap asks again.
 */

type Dialog = typeof GlobalSearchDialog

/** How long the page waits for an idle moment before it fetches the dialog anyway. */
const IDLE_TIMEOUT_MS = 3000
/** Where the browser has no idle callback (Safari): the wait before fetching. */
const NO_IDLE_DELAY_MS = 1000

let loaded: Dialog | null = null
const listeners = new Set<() => void>()

let pending: Promise<boolean> | null = null

/** Fetches the dialog once per document; says whether it is here. A failed fetch is asked for again at the next call. */
function loadDialog(): Promise<boolean> {
  if (loaded) return Promise.resolve(true)
  pending ??= quietImport(() => import('./global-search-dialog'))
    .then((module) => {
      loaded = module.GlobalSearchDialog
      return true
    })
    .catch(() => false)
    .finally(() => {
      pending = null
      for (const listener of listeners) listener()
    })
  return pending
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const currentDialog = () => loaded
const noDialog = () => null

export function GlobalSearchDialogLoader({
  open,
  onOpenChange,
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  const Loaded = useSyncExternalStore(subscribe, currentDialog, noDialog)

  useEffect(() => {
    const prefetch = () => void loadDialog()
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(prefetch, { timeout: IDLE_TIMEOUT_MS })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(prefetch, NO_IDLE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [])

  // Opened before the idle fetch: it is asked for now. A fetch that fails closes the search again, so the next tap
  // (a new `open`) asks once more rather than leaving the dock's button on a search that never comes.
  useEffect(() => {
    if (!open) return
    void loadDialog().then((ok) => {
      if (!ok) onOpenChange(false)
    })
  }, [open, onOpenChange])

  return Loaded ? <Loaded open={open} onOpenChange={onOpenChange} /> : null
}
