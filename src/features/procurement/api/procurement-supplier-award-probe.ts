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
 *   is never kept and never taken for a no; the render then has no verdict and goes out `no-store`.
 * - An answer is kept per code for at most `ttlMs` (an hour: a release's award write changes answers in place before the
 *   snapshot moves), and only while it is of the newest snapshot (`dataAsOf`) any answer here has named: an answer
 *   naming a newer one drops every answer kept from older ones (the naming refill). A refusal names no snapshot; it is
 *   kept under the newest seen when it came. An answer older than the newest seen is used once, not kept.
 * - Concurrent renders of one code share one read.
 * - At most `inFlight` reads run at once in a process; past that a read is not started and fails at once as busy.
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

export class AwardProbeBusyError extends Error {
  constructor() {
    super('contract-award probe: too many reads in flight')
    this.name = 'AwardProbeBusyError'
  }
}

/** A read in flight when its code was forgotten (found withheld): its answer is of before, so it fails, unkept. */
export class AwardProbeDroppedError extends Error {
  constructor() {
    super('contract-award probe: the code was withheld while it was read')
    this.name = 'AwardProbeDroppedError'
  }
}

/**
 * The probe: asks for a code's answer. `forget` drops the answer kept for a code, and a read of it in flight then
 * fails for every asker and keeps nothing: a render that joined it has no verdict, so goes out noindex and `no-store`.
 */
export interface AwardProbe {
  (cui: string): Promise<boolean>
  readonly forget: (cui: string) => void
}

export function createAwardProbe({
  read,
  ttlMs,
  inFlight,
  maxEntries,
  now = Date.now,
}: {
  readonly read: (cui: string) => Promise<SupplierAwardsAnswer>
  readonly ttlMs: number
  readonly inFlight: number
  readonly maxEntries: number
  readonly now?: () => number
}): AwardProbe {
  interface Kept {
    readonly awarded: boolean
    readonly snapshot: string | null
    readonly expires: number
  }
  const kept = new Map<string, Kept>()
  /** Reads in flight per code; `drop` stops one from keeping its answer (a `forget` while it runs). */
  const flights = new Map<string, { readonly value: Promise<boolean>; readonly drop: () => void }>()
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

  const probe = (cui: string): Promise<boolean> => {
    const at = now()
    const hit = kept.get(cui)
    if (hit && hit.expires > at && hit.snapshot === newest) return Promise.resolve(hit.awarded)
    if (hit) kept.delete(cui)
    const flight = flights.get(cui)
    if (flight) return flight.value
    if (running >= inFlight) return Promise.reject(new AwardProbeBusyError())
    running += 1
    let dropped = false
    const value = Promise.resolve()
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
      })
    flights.set(cui, {
      value,
      drop: () => {
        dropped = true
      },
    })
    return value
  }
  const forget = (cui: string): void => {
    kept.delete(cui)
    flights.get(cui)?.drop()
  }
  return Object.assign(probe, { forget })
}

const PROBE_DEADLINE_MS = 6_000

/**
 * Reads in flight a process may run, by the deployment's `VITE_APP_ENVIRONMENT` (PROC-004): one in production, where
 * the pods scale to eight; two elsewhere (Chronos dev runs two fixed replicas).
 */
export function probeInFlight(environment: string): number {
  return perPodInFlight(environment)
}

/** The process's probe: an hour per code at most, the environment's reads in flight, ten thousand codes kept. */
export const supplierHasAwards = createAwardProbe({
  read: (cui) => fetchSupplierHasAwards(cui, withDeadline(undefined, PROBE_DEADLINE_MS)),
  ttlMs: 60 * 60 * 1000,
  inFlight: probeInFlight(env.VITE_APP_ENVIRONMENT),
  maxEntries: 10_000,
})
