import { z } from 'zod'
import { graphqlQuery, GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { buyerSeriesSchema, procurementBuyerQuery, type BuyerField } from './graphql/procurement-buyer-queries'
import { cutoffMonth } from '../lib/home-model'
import type { Cutoff } from '../lib/profile-period'

/**
 * SEAP's cutoff month per population — the newest month complete enough to
 * read, derived from the national monthly counts (the API's own `maxMonth`
 * names a month with a trickle of records). The same for every profile page,
 * so it is read once per ten minutes and shared by the buyer's and the
 * firm's pages.
 */

/** SEAP loads daily at most. */
const CUTOFF_KEEP_MS = 10 * 60 * 1000
/** A shared read has no reader's deadline: it gets its own. */
const CUTOFF_TIMEOUT_MS = 5_000
const DIRECT = { grain: 'direct_acquisition' } as const
const AWARDS = { grain: 'contract', recordKind: 'contract_award' } as const

/**
 * A cutoff and the analysis builds it was read from, one per population: a
 * page that pins its reads to its population's build reads one generation.
 * Direct acquisitions release 1 publishes direct purchases on their own
 * clock, so the two builds differ once it is on. `build` names the pair, for
 * a page that keeps one key for both.
 */
export interface BuildCutoff extends Cutoff {
  readonly builds: { readonly direct: string; readonly contract: string }
  readonly build: string
  /**
   * The first award day the contract figures count (`meta.caAwardDayFrom`, procurement-da-api 30 November 2026: the
   * money build's floor). Null when the API does not say it yet: a reader then keeps its own fallback.
   */
  readonly contractFloor: string | null
}

const buildSchema = z.array(z.object({ meta: z.object({ buildId: z.string(), caAwardDayFrom: z.string().nullish() }) })).min(1)

/**
 * The API's schema does not know the floor field yet (a client deployed first): its validation refuses the query
 * whole, every error naming the unknown field. Any other error (a resolver's, naming the field or not) is a failure.
 */
function isFloorFieldRefused(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.length > 0 && error.graphQLErrors.every((entry) => /^Cannot query field "caAwardDayFrom"/u.test(entry.message))
}

const cutoffReads = new Map<number, { readonly at: number; readonly read: Promise<BuildCutoff> }>()

export const NO_CUTOFF: Cutoff = { direct: null, contract: null }

/** Drops the kept cutoff: the build it was read from is no longer the API's (a page's pinned read was refused). */
export function forgetProcurementCutoff(latest: number): void {
  cutoffReads.delete(latest)
}

/**
 * The cutoff for the year after `latest` (the last complete year), kept; a
 * failed or timed-out read is forgotten. Not bound to one reader's signal —
 * it is shared — but to a timeout of its own.
 */
export function readProcurementCutoff(latest: number, now: number = Date.now()): Promise<BuildCutoff> {
  const kept = cutoffReads.get(latest)
  if (kept && now - kept.at < CUTOFF_KEEP_MS) return kept.read
  const part = latest + 1
  const fieldsWith = (floor: boolean): BuyerField[] => [
    { alias: 'nationalDirectMonths', kind: 'series', scope: { ...DIRECT, from: `${latest}-01`, to: `${part}-12` }, args: 'bucket: month, measure: recordCount', withBuild: true },
    { alias: 'nationalAwardMonths', kind: 'series', scope: { ...AWARDS, from: `${latest}-01`, to: `${part}-12` }, args: 'bucket: month, measure: recordCount', withBuild: true, withFloor: floor },
  ]
  const variables = Object.fromEntries(fieldsWith(false).map((field) => [field.alias, field.scope]))
  const signal = AbortSignal.timeout(CUTOFF_TIMEOUT_MS)
  const ask = (floor: boolean) => graphqlQuery<Readonly<Record<string, unknown>>>(procurementBuyerQuery('ProcurementCutoff', fieldsWith(floor), false), variables, { operationName: 'ProcurementCutoff', signal })
  // An API from before the floor field: read once more without it, and the floor is unknown.
  const read = ask(true).catch((error: unknown) => {
    if (!isFloorFieldRefused(error)) throw error
    return ask(false)
  }).then((raw): BuildCutoff => {
    const months = (alias: string) => (buyerSeriesSchema.parse(raw[alias])[0]?.points ?? []).map((point) => ({ month: point.bucket, count: point.value ?? 0 }))
    // Each population's build, read with its months: the pages pin each population's reads to its own.
    const award = buildSchema.parse(raw.nationalAwardMonths)[0]!.meta
    const builds = { direct: buildSchema.parse(raw.nationalDirectMonths)[0]!.meta.buildId, contract: award.buildId }
    const floor = award.caAwardDayFrom ?? null
    return {
      contractFloor: floor !== null && /^\d{4}-\d{2}-\d{2}$/u.test(floor) ? floor : null,
      direct: cutoffMonth(months('nationalDirectMonths'), latest),
      contract: cutoffMonth(months('nationalAwardMonths'), latest),
      builds,
      build: builds.direct === builds.contract ? builds.direct : `${builds.direct}|${builds.contract}`,
    }
  })
  read.catch(() => {
    if (cutoffReads.get(latest)?.read === read) cutoffReads.delete(latest)
  })
  cutoffReads.set(latest, { at: now, read })
  return read
}

/** The shared cutoff as a result rather than a failure: a failed read is no cutoff (no build, no contract floor), said. */
export function readCutoffOutcome(latest: number): Promise<{ readonly cutoff: Cutoff; readonly build: string | null; readonly contractFloor: string | null; readonly failed: boolean }> {
  return readProcurementCutoff(latest).then(
    ({ build, builds: _builds, contractFloor, ...cutoff }) => ({ cutoff, build, contractFloor, failed: false }),
    () => ({ cutoff: NO_CUTOFF, build: null, contractFloor: null, failed: true }),
  )
}

/** Waits for a read the reader's signal cannot cancel (a shared one, or one without a signal), but not past the reader leaving. */
export function untilAborted<T>(read: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return read
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise<T>((resolve, reject) => {
    const leave = () => reject(signal.reason)
    signal.addEventListener('abort', leave, { once: true })
    read.then(
      (value) => {
        signal.removeEventListener('abort', leave)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', leave)
        reject(error)
      },
    )
  })
}
