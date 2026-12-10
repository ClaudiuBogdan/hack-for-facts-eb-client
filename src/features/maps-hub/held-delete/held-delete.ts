import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'

/**
 * Delete with undo (decision 2). The row leaves its list at once and a notice „… a fost ștearsă. Anulează” shows for
 * 8 s; the DELETE is *held* meanwhile, so „Anulează” needs no restore endpoint. It is sent when the notice closes (on
 * its own or dismissed), or by `flushHeldDeletes` when the page is left or hidden (`useHeldDeleteFlush`).
 *
 * The holds live here, at module level, not in a page: the series page navigates to the list right after holding, and
 * that move must neither send nor forget it. A key stays in the set (the row stays hidden) until its request settles:
 * it leaves on undo, on refusal (the row comes back, `onFailed` says why), and after `onSent`.
 */

export const HELD_DELETE_MS = 8000

export type HeldKey = `map:${string}` | `series:${string}` | `draft:${string}`

export interface HoldDeleteInput {
  readonly key: HeldKey
  /** Translated, e.g. „Seria „…” a fost ștearsă.” */
  readonly notice: string
  /** Translated „Anulează”. */
  readonly undoLabel: string
  /** Starts its request synchronously (`PreparedDelete.send`, or a storage removal); a synchronous throw is a refusal. */
  readonly send: () => Promise<void>
  /** E.g. invalidate the list, remove the detail query. Runs before the key leaves the set. */
  readonly onSent?: () => void
  /** The row is already back; say why. Always given the error object itself. */
  readonly onFailed: (error: unknown) => void
}

interface Hold {
  readonly input: HoldDeleteInput
  readonly toastId: string | number
  /** `waiting`: the notice is up, undo still possible. `sending`: the request is out; only its outcome moves it. */
  phase: 'waiting' | 'sending'
}

const holds = new Map<HeldKey, Hold>()
const subscribers = new Set<() => void>()
const EMPTY_KEYS: ReadonlySet<HeldKey> = new Set()
let snapshot: ReadonlySet<HeldKey> = EMPTY_KEYS

function changed() {
  snapshot = holds.size === 0 ? EMPTY_KEYS : new Set(holds.keys())
  for (const subscriber of subscribers) subscriber()
}

function drop(key: HeldKey) {
  if (holds.delete(key)) changed()
}

function startSend(send: () => Promise<void>): Promise<void> {
  try {
    return send()
  } catch (error) {
    return Promise.reject(error)
  }
}

/** Sends one waiting hold now; a hold already sending, released or unknown is left alone. */
function sendNow(key: HeldKey) {
  const hold = holds.get(key)
  if (!hold || hold.phase !== 'waiting') return
  hold.phase = 'sending'
  const { onSent, onFailed } = hold.input
  void startSend(hold.input.send).then(
    () => {
      try {
        onSent?.()
      } finally {
        drop(key)
      }
    },
    (error: unknown) => {
      drop(key)
      onFailed(error)
    },
  )
}

/** „Anulează”: the row comes back; a dismiss that follows the click finds nothing to send. */
function undo(key: HeldKey) {
  if (holds.get(key)?.phase === 'waiting') drop(key)
}

/** Hides the row and shows the notice; the DELETE waits for the notice to close. A key already held is ignored. */
export function holdDelete(input: HoldDeleteInput): void {
  const { key } = input
  if (holds.has(key)) return
  const toastId = toast(input.notice, {
    duration: HELD_DELETE_MS,
    action: { label: input.undoLabel, onClick: () => undo(key) },
    onAutoClose: () => sendNow(key),
    onDismiss: () => sendNow(key),
  })
  holds.set(key, { input, toastId, phase: 'waiting' })
  changed()
}

/** Sends every waiting hold now and closes its notice: the page is being left or hidden. */
export function flushHeldDeletes(): void {
  for (const [key, hold] of [...holds]) {
    if (hold.phase !== 'waiting') continue
    sendNow(key)
    toast.dismiss(hold.toastId)
  }
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber)
  return () => {
    subscribers.delete(subscriber)
  }
}

function getSnapshot() {
  return snapshot
}

function getServerSnapshot() {
  return EMPTY_KEYS
}

/** The keys of rows to hide. The server, and the first render that hydrates, see the empty set. */
export function useHeldDeleteKeys(): ReadonlySet<HeldKey> {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
