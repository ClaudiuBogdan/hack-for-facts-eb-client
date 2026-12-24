import { env } from '@/config/env'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { perPodInFlight } from '@/lib/ssr/in-flight-cap'
import { fetchSupplierHasAwards, type SupplierAwardsAnswer } from './procurement-supplier-awards'

/**
 * The server render's one question about a firm with no direct purchase: has its code any published contract award
 * (owner, D5, via root 28 November 2026: such a firm is indexed as any supplier's page)? Only the yes or no is kept.
 *
 * The API answers it from a winner summary that scans the winners view on the production database, about 0.7 s of
 * database time a call whatever the code. The limits are procurement-prod's (via procurement-da-api, 28 November 2026):
 * - Only an answer is kept: a yes, a no, or the API's refusal of the code (a no). A failure, a timeout or a busy probe
 *   is never kept and never taken for a no; the render then has no verdict and goes out as a 503.
 * - An answer is kept per code for at most `ttlMs` (an hour: a release's award write changes answers in place before the
 *   snapshot moves), and only while it is of the newest snapshot (`dataAsOf`) any answer here has named: an answer
 *   naming a newer one drops every answer kept from older ones (the naming refill). A refusal names no snapshot; it is
 *   kept under the newest seen when it came. An answer older than the newest seen is used once, not kept.
 * - Concurrent renders of one code share one read.
 * - At most `inFlight` reads run at once in a process. Past that a code waits its turn in a line, first come first
 *   served, of at most `maxWaiting` codes and for at most `waitMs`; a full line or a turn that does not come fails as
 *   busy. A crawl of these firms' pages asks for several at once, and a refusal at once left most without a verdict.
 *   Per environment (`probeInFlight`, PROC-004): two outside production (Chronos dev's two fixed replicas: four in
 *   all, procurement-prod's bound there), one in production (its autoscaler runs two to eight pods: eight at most,
 *   procurement-prod's word of 28 November 2026, to be lowered if their measurement before the switch says so).
 *
 * Nothing is served past its hour (no stale-while-revalidate, unlike `createServerMemo`).
 *
 * This keeps no direct purchase and no award: D6 keeps direct-purchase reads out of the server process, and a winner's
 * code or name can be withdrawn; a yes or no about a code the route names is neither. A code withdrawn meanwhile is
 * refused by the profile read first, and its page answers 404 whatever is kept here. A code the API answers as
 * withheld (D6, or not shown by its names view: PROC-DG0B) is never asked: the render serves its page noindex and drops
 * any answer kept from before (`forget`).
 */

/** The line was full, or the code's turn did not come in time: nothing was read. */
export class AwardProbeBusyError extends Error {
  constructor() {
    super('contract-award probe: no turn in time')
    this.name = 'AwardProbeBusyError'
  }
}

/** A code forgotten (found withheld) while it waited or was read: an answer from before is no answer, so it fails, unkept. */
export class AwardProbeDroppedError extends Error {
  constructor() {
    super('contract-award probe: the code was withheld while it was read')
    this.name = 'AwardProbeDroppedError'
  }
}

/**
 * The probe: asks for a code's answer, for a reader who may leave (`signal`): the last one gone gives up the code's
 * place in the line, and a read already running goes on, for whoever asks next. `forget` drops the answer kept for a
 * code, its place in the line, or its read in flight, which then fails for every asker and keeps nothing: a render that
 * joined it has no verdict.
 */
export interface AwardProbe {
  (cui: string, signal?: AbortSignal): Promise<boolean>
  readonly forget: (cui: string) => void
}

export function createAwardProbe({
  read,
  ttlMs,
  inFlight,
  maxWaiting,
  waitMs,
  maxEntries,
  now = Date.now,
}: {
  readonly read: (cui: string) => Promise<SupplierAwardsAnswer>
  readonly ttlMs: number
  readonly inFlight: number
  readonly maxWaiting: number
  readonly waitMs: number
  readonly maxEntries: number
  readonly now?: () => number
}): AwardProbe {
  interface Kept {
    readonly awarded: boolean
    readonly snapshot: string | null
    readonly expires: number
  }
  const kept = new Map<string, Kept>()
  interface Flight {
    readonly value: Promise<boolean>
    /** Who waits for it: the last to leave takes the code out of the line. */
    askers: number
    readonly leave: () => void
    /** The code was forgotten: out of the line, or its answer unkept. */
    readonly drop: () => void
  }
  /** One per code, waiting in the line or being read. */
  const flights = new Map<string, Flight>()
  /** The codes waiting for a read, the first to come first. */
  const line: { readonly start: () => void }[] = []
  /** The newest `dataAsOf` an answer has named; ISO timestamps of one form, so they order as strings. */
  let newest: string | null = null
  let running = 0

  const keep = (cui: string, entry: Kept, at: number) => {
    kept.delete(cui)
    if (kept.size >= maxEntries) for (const [key, old] of kept) if (old.expires <= at || old.snapshot !== newest) kept.delete(key)
    // A Map iterates in insertion order: the first key is the oldest answer.
    while (kept.size >= maxEntries) {
      const oldest = kept.keys().next()
      if (oldest.done) break
      kept.delete(oldest.value)
    }
    kept.set(cui, entry)
  }

  const startNext = () => {
    while (running < inFlight) {
      const next = line.shift()
      if (!next) return
      next.start()
    }
  }

  /** Reads the code now, or puts it in the line; null when the line is full. */
  const enter = (cui: string): Flight | null => {
    if (running >= inFlight && line.length >= maxWaiting) return null
    let resolve!: (awarded: boolean) => void
    let reject!: (error: unknown) => void
    const value = new Promise<boolean>((onAnswer, onFailure) => {
      resolve = onAnswer
      reject = onFailure
    })
    // Every asker may have left by the time it settles.
    value.catch(() => undefined)
    let dropped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const place = {
      start: () => {
        clearTimeout(timer)
        running += 1
        const at = now()
        Promise.resolve()
          .then(() => read(cui))
          .then((answer) => {
            // The code was found withheld while this read ran: its answer is of before, and no render takes it.
            if (dropped) throw new AwardProbeDroppedError()
            if (answer.dataAsOf !== null && (newest === null || answer.dataAsOf > newest)) newest = answer.dataAsOf
            const snapshot = answer.dataAsOf ?? newest
            if (snapshot === newest) keep(cui, { awarded: answer.awarded, snapshot, expires: at + ttlMs }, at)
            return answer.awarded
          })
          .finally(() => {
            running -= 1
            flights.delete(cui)
            startNext()
          })
          .then(resolve, reject)
      },
    }
    /** Out of the line, its place free for another; false once its read has started. */
    const giveUp = (error: Error): boolean => {
      const index = line.indexOf(place)
      if (index < 0) return false
      line.splice(index, 1)
      clearTimeout(timer)
      flights.delete(cui)
      reject(error)
      return true
    }
    const flight: Flight = {
      value,
      askers: 0,
      leave: () => {
        flight.askers -= 1
        if (flight.askers === 0) giveUp(new AwardProbeBusyError())
      },
      drop: () => {
        if (!giveUp(new AwardProbeDroppedError())) dropped = true
      },
    }
    flights.set(cui, flight)
    if (running < inFlight) place.start()
    else {
      line.push(place)
      timer = setTimeout(() => giveUp(new AwardProbeBusyError()), waitMs)
    }
    return flight
  }

  const probe = (cui: string, signal?: AbortSignal): Promise<boolean> => {
    if (signal?.aborted) return Promise.reject(signal.reason)
    const hit = kept.get(cui)
    if (hit && hit.expires > now() && hit.snapshot === newest) return Promise.resolve(hit.awarded)
    if (hit) kept.delete(cui)
    const flight = flights.get(cui) ?? enter(cui)
    if (!flight) return Promise.reject(new AwardProbeBusyError())
    flight.askers += 1
    if (!signal) return flight.value
    return new Promise((resolve, reject) => {
      const left = () => {
        flight.leave()
        reject(signal.reason)
      }
      signal.addEventListener('abort', left, { once: true })
      void flight.value.then(resolve, reject).finally(() => signal.removeEventListener('abort', left))
    })
  }
  const forget = (cui: string): void => {
    kept.delete(cui)
    flights.get(cui)?.drop()
  }
  return Object.assign(probe, { forget })
}

const PROBE_DEADLINE_MS = 6_000

/**
 * The line's bounds, so that a page still answers within about 2 s (the limit of its siblings). On dev, 24 December 2026,
 * one question took 58 ms (median of 20 firms without a direct purchase; 71 ms on average, p95 138 ms), and such a page
 * 0.2–0.45 s in all. So 1.2 s in the line leaves room for the profile before it and the read after it. The twelfth in the
 * line waits 0.85 s on average, which leaves room for a few slow ones; a longer line would mostly wait for nothing.
 */
const LINE_WAIT_MS = 1_200
const LINE_LENGTH = 12

/**
 * Reads in flight a process may run, by the deployment's `VITE_APP_ENVIRONMENT` (PROC-004): one in production, where
 * the pods scale to eight; two elsewhere (Chronos dev runs two fixed replicas).
 */
export function probeInFlight(environment: string): number {
  return perPodInFlight(environment)
}

/** The process's probe: an hour per code at most, the environment's reads in flight, a short line, ten thousand codes kept. */
export const supplierHasAwards = createAwardProbe({
  read: (cui) => fetchSupplierHasAwards(cui, withDeadline(undefined, PROBE_DEADLINE_MS)),
  ttlMs: 60 * 60 * 1000,
  inFlight: probeInFlight(env.VITE_APP_ENVIRONMENT),
  maxWaiting: LINE_LENGTH,
  waitMs: LINE_WAIT_MS,
  maxEntries: 10_000,
})
