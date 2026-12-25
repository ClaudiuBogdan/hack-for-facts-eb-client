import { untilAborted, withDeadline } from './deadline-signal'
import { createInFlightCap } from './in-flight-cap'

/**
 * Reads the server starts for an address of its own: bounded in number and in time. A read is told of its limit by the
 * signal, and is over at it even when it takes none.
 */
export function createBoundedRead(what: string, { atOnce, limitMs }: { readonly atOnce: number; readonly limitMs: number }) {
  const place = createInFlightCap(what, atOnce)
  return <T>(read: (signal: AbortSignal | undefined) => Promise<T>): Promise<T> =>
    place(() => {
      const limit = withDeadline(undefined, limitMs)
      return untilAborted(read(limit), limit)
    })
}
