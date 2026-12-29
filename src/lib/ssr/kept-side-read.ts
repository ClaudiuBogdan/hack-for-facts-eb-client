import { untilAborted, withDeadline } from './deadline-signal'
import { sideRead } from './side-read'

/**
 * How long a render waits when nothing is kept yet: an older answer is better than a wait, and no answer better than a
 * long one. For what stands beside a page's own content; a list that is the page may take longer (`parliament-list-ssr.ts`).
 */
const WAIT_MS = 300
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
 * here in time.
 *
 * For `keepMs` an answer serves every render. After that, and once it is not current any more (`isCurrent`), it still
 * does, while one read behind it brings the next: a render waits only where nothing is kept, and never longer than
 * `waitMs`. Past `maxAgeMs` an answer is dropped. A failed read is tried again once a minute, and no render waits for
 * that try: a page costs the same while the API is down.
 *
 * For public answers every reader gets alike: the read carries no reader's signal and no identity.
 */
export function createKeptSideRead<T>({
  keepMs,
  maxAgeMs,
  waitMs = WAIT_MS,
  isWhole = () => true,
  maxKeys = Number.POSITIVE_INFINITY,
}: {
  readonly keepMs: number
  readonly maxAgeMs: number
  /** For a page whose links or names are in this read: a longer wait than the usual one where nothing is kept. */
  readonly waitMs?: number
  /** An answer that is not whole is a failed read. */
  readonly isWhole?: (value: T) => boolean
  /** Bounds the answers kept: the one asked for longest ago goes first. */
  readonly maxKeys?: number
}) {
  const reads = new Map<string, Kept<T>>()

  const dropOld = () => {
    const oldest = Date.now() - maxAgeMs
    for (const [key, kept] of reads) {
      if (kept.answer && kept.answer.readAt < oldest) kept.answer = null
      if (!kept.answer && !kept.flight && kept.triedAt < oldest) reads.delete(key)
    }
  }

  const start = (kept: Kept<T>, read: (signal: AbortSignal | undefined) => Promise<T>) => {
    const readAt = Date.now()
    kept.triedAt = readAt
    const limit = withDeadline(undefined, READ_DEADLINE_MS)
    // Against the limit itself: a read that takes no signal would otherwise be under way for good.
    kept.flight = untilAborted(new Promise<T>((resolve) => resolve(read(limit))), limit).then(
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

  return async function readKept(
    key: string,
    read: (signal: AbortSignal | undefined) => Promise<T>,
    { isCurrent = () => true }: { readonly isCurrent?: (value: T) => boolean } = {},
  ): Promise<T | undefined> {
    dropOld()
    const kept = reads.get(key) ?? { answer: null, flight: null, triedAt: Number.NEGATIVE_INFINITY, failed: false }
    // Set anew, so that the first key is the one asked for longest ago.
    reads.delete(key)
    reads.set(key, kept)
    if (reads.size > maxKeys) reads.delete(reads.keys().next().value ?? key)

    const isFresh = kept.answer !== null && Date.now() - kept.answer.readAt < keepMs && isCurrent(kept.answer.value)
    const isRetry = kept.failed
    if (!isFresh && !kept.flight && (!kept.failed || Date.now() - kept.triedAt >= RETRY_MS)) start(kept, read)
    const { flight } = kept
    if (!kept.answer && flight && !isRetry) await sideRead(() => flight, undefined, { ms: waitMs, isServer: true })
    return kept.answer?.value
  }
}
