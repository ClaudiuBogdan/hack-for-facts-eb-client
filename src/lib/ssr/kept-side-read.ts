import { withDeadline } from './deadline-signal'
import { createServerMemo } from './server-memo'
import { sideRead } from './side-read'

/** How long the read itself may take: longer than any render waits, so that a late answer still serves the next one. */
const READ_DEADLINE_MS = 10_000
const RETRY_MS = 60_000

/**
 * A read a page can do without (`sideRead`), kept in the server process (`createServerMemo`): `undefined` when it failed
 * and when it was not here within `waitMs`. Only the renders before the first answer wait at all. After it a render takes
 * what is kept, however old, and one read behind it brings the next; a failed read is tried again once a minute, behind
 * the renders too, so that a page costs the same while the API is down.
 *
 * For public answers every reader gets alike: the read carries no reader's signal and no identity.
 */
export function createKeptSideRead<T>({
  keepMs,
  waitMs,
  isWhole = () => true,
}: {
  readonly keepMs: number
  readonly waitMs: number
  /** An answer that is not whole is a failed read. */
  readonly isWhole?: (value: T) => boolean
}) {
  const answers = createServerMemo<T>(keepMs, { keep: isWhole })
  // The last try, a failed one included.
  const tries = createServerMemo<T | undefined>(RETRY_MS)
  return function readKept(key: string, read: (signal: AbortSignal | undefined) => Promise<T>): Promise<T | undefined> {
    const attempt = () =>
      answers(key, () => read(withDeadline(undefined, READ_DEADLINE_MS))).then(
        (value) => (isWhole(value) ? value : undefined),
        () => undefined,
      )
    return sideRead(() => tries(key, attempt), undefined, { ms: waitMs, isServer: true })
  }
}
