import { withDeadline } from './deadline-signal'
import { sideRead } from './side-read'

/** How long the read itself may take: longer than any render waits, so that a late answer still serves the next one. */
const READ_DEADLINE_MS = 10_000
const RETRY_MS = 60_000

type Kept<T> = {
  answer: { readonly value: T; readonly readAt: number } | null
  /** The read under way. It never fails: a failed one leaves the answer as it was. */
  flight: Promise<void> | null
  triedAt: number
  failed: boolean
}

/**
 * A read a page can do without (`sideRead`), kept in the server process: `undefined` when it failed and when it was not
 * here within `waitMs`.
 *
 * For `keepMs` an answer serves every render. After that it still does, while one read behind it brings the next; past
 * `maxAgeMs` it is not served any more, and a render waits for a fresh one as the first render did. A failed read is
 * tried again once a minute, and no render waits for that try: a page costs the same while the API is down.
 *
 * For public answers every reader gets alike: the read carries no reader's signal and no identity.
 */
export function createKeptSideRead<T>({
  keepMs,
  maxAgeMs = Number.POSITIVE_INFINITY,
  waitMs,
  isWhole = () => true,
}: {
  readonly keepMs: number
  readonly maxAgeMs?: number
  readonly waitMs: number
  /** An answer that is not whole is a failed read. */
  readonly isWhole?: (value: T) => boolean
}) {
  const reads = new Map<string, Kept<T>>()

  const start = (kept: Kept<T>, read: (signal: AbortSignal | undefined) => Promise<T>) => {
    const readAt = Date.now()
    kept.triedAt = readAt
    kept.flight = new Promise<T>((resolve) => resolve(read(withDeadline(undefined, READ_DEADLINE_MS)))).then(
      (value) => {
        kept.flight = null
        kept.failed = !isWhole(value)
        if (!kept.failed) kept.answer = { value, readAt }
      },
      () => {
        kept.flight = null
        kept.failed = true
      },
    )
  }

  return async function readKept(key: string, read: (signal: AbortSignal | undefined) => Promise<T>): Promise<T | undefined> {
    const kept = reads.get(key) ?? { answer: null, flight: null, triedAt: Number.NEGATIVE_INFINITY, failed: false }
    reads.set(key, kept)
    const served = () => (kept.answer && Date.now() - kept.answer.readAt <= maxAgeMs ? kept.answer.value : undefined)

    const isFresh = kept.answer !== null && Date.now() - kept.answer.readAt < keepMs
    const isRetry = kept.failed
    if (!isFresh && !kept.flight && (!kept.failed || Date.now() - kept.triedAt >= RETRY_MS)) start(kept, read)
    const { flight } = kept
    if (served() === undefined && flight && !isRetry) await sideRead(() => flight, undefined, { ms: waitMs, isServer: true })
    return served()
  }
}
