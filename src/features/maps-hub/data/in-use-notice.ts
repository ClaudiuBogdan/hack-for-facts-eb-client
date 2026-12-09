import { useCallback, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { t } from '@lingui/core/macro'
import { isAuthRequired } from '@/lib/api/auth-required'
import { readDatasetInUse } from './dataset-in-use'

/**
 * The server refused to delete a series because a map uses it. The refusal can arrive after the page that held the
 * delete is gone (the series page moves to the list as it holds), so it is announced here: the hub, when it is on
 * screen, opens its in-use dialog; otherwise a toast says it. Only map ids travel: the refusal also names other
 * people's maps, whose titles are never kept, shown, logged or reported.
 */
export interface InUseNotice {
  readonly series: { readonly id: string; readonly title: string }
  readonly mapIds: readonly string[]
}

let current: InUseNotice | null = null
const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    // A notice the hub did not close leaves with it: it must not open again on the next visit.
    if (listeners.size === 0) current = null
  }
}

const readNotice = () => current
const readNoNotice = () => null

export function announceInUse(input: InUseNotice): void {
  if (listeners.size === 0) {
    const title = input.series.title
    toast.error(t`“${title}” wasn't deleted: a map uses it.`)
    return
  }
  current = input
  notify()
}

/** For the hub: the notice to show, and how to close it. */
export function useInUseNotice(): { readonly notice: InUseNotice | null; readonly clear: () => void } {
  const notice = useSyncExternalStore(subscribe, readNotice, readNoNotice)
  const clear = useCallback(() => {
    current = null
    notify()
  }, [])
  return { notice, clear }
}

/** Why a series delete did not happen, by its kind; never the API's own message. */
function seriesDeleteFailure(error: unknown, title: string): string {
  if (isAuthRequired(error)) return t`Sign in again to delete the series.`
  if (error instanceof TypeError || (error instanceof DOMException && error.name === 'AbortError'))
    return t`“${title}” may not have been deleted: the connection was interrupted. Check the list and try again.`
  return t`“${title}” wasn't deleted. Try again.`
}

/** A held series delete that failed: the in-use refusal opens the dialog (or its toast), any other failure says why. */
export function announceSeriesDeleteFailure({ series, error }: { readonly series: InUseNotice['series']; readonly error: unknown }): void {
  const inUse = readDatasetInUse(error)
  if (inUse) announceInUse({ series, mapIds: inUse.mapIds })
  else toast.error(seriesDeleteFailure(error, series.title))
}
