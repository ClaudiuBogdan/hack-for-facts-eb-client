import { throwIfCancelled, untilAborted, withDeadline } from './deadline-signal'

/**
 * How long a server render waits for a read its page can do without. Shorter than any page's own limit, so that such a
 * read costs the page its figure and never its name.
 */
export const SIDE_READ_DEADLINE_MS = 2_500

/**
 * A read the page can do without: `undefined` when it fails and when it is late, so a late one costs no more than a
 * failed one. `signal` is the page's: past the page's own limit this read has failed too, and only a reader who left
 * fails it. The limit is the server's alone; in the browser the page is on the screen and waits for the answer. A read
 * that takes no signal is no longer waited for. `ms: Infinity`: the page's limit, for a read that has to name the page.
 */
export async function sideRead<T>(
  read: (signal: AbortSignal | undefined) => Promise<T>,
  signal?: AbortSignal,
  { ms = SIDE_READ_DEADLINE_MS, isServer = typeof window === 'undefined' }: { readonly ms?: number; readonly isServer?: boolean } = {},
): Promise<T | undefined> {
  const limit = isServer ? withDeadline(signal, ms) : signal
  try {
    return await untilAborted(read(limit), limit)
  } catch {
    throwIfCancelled(signal)
    return undefined
  }
}
