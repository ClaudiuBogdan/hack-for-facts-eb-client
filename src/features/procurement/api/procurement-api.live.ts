/**
 * Live procurement data via the redesign GraphQL API. Mirrors the parliament
 * module: every request goes through the shared `graphqlQuery` transport, raw
 * responses are Zod-parsed, then mapped onto the UI's procurement types.
 *
 * Contract: the running redesign endpoint at `/api/v1/graphql`. Procurement is
 * live-only: failures surface to the caller and are never replaced by fixtures.
 */
import { isNaturalPersonKey } from '../lib/withheld-party'
import type { ProcurementGrainAnalytics } from '@/schemas/procurement'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { createServerMemo } from '@/lib/ssr/server-memo'
import {
  PROCUREMENT_AGGREGATES_QUERY,
  PROCUREMENT_CPV_DIVISIONS_QUERY,
  PROCUREMENT_PARTY_NAMES_QUERY,
  procurementAggregatesResponseSchema,
  procurementCpvDivisionsResponseSchema,
  procurementPartyNamesResponseSchema,
  type RawProcurementCpvDivision,
  type RawProcurementAggregates,
} from './graphql/procurement-queries'
import { mapGrainAnalytics } from './graphql/procurement-mappers'
import {
  buildScopeFilter,
  type ProcurementScopeFilterInput,
} from './graphql/procurement-filters'
import {
  resetProcurementReferenceCacheForTests,
} from './procurement-reference-api'

/**
 * Rows per aggregate ranking of a firm's direct purchases (server cap is
 * 100): a compact top-10, never padded with mock rows (B1, 2026-07). Deeper
 * rankings are the analytics page's.
 */
const TOP_N = 10

// ── shared reference caches ─────────────────────────────────────────────────

/**
 * The CPV divisions' names and the parties' canonical names change with an
 * API release, not from one page to the next: each is kept for six hours, as
 * the analytics page keeps the same vocabulary (`procurement-analytics-ssr.ts`),
 * then read again. Past the window the divisions are served stale while one
 * read refreshes them; a party's name is read again with the next page that
 * needs it.
 */
const KEEP_REFERENCE_MS = 6 * 60 * 60 * 1000
/** Party names are keyed by CUI, an open set: past this many, the oldest go. */
const MAX_PARTY_NAMES = 5_000

let cpvDivisions = createServerMemo<RawProcurementCpvDivision[]>(KEEP_REFERENCE_MS)
/** `null`: the spine has no name for the CUI (it stays a CUI). */
const partyNameCache = new Map<string, { readonly name: string | null; readonly expires: number }>()

function loadCpvDivisions(): Promise<RawProcurementCpvDivision[]> {
  return cpvDivisions('all', () =>
    graphqlQuery<unknown>(
      PROCUREMENT_CPV_DIVISIONS_QUERY,
      {},
      { operationName: 'ProcurementCpvDivisions' },
    ).then(
      (data) =>
        procurementCpvDivisionsResponseSchema.parse(data)
          .procurementCpvDivisions,
    ),
  )
}

/** A kept name inside its window; an expired one is forgotten, so the caller reads it again. */
function cachedPartyName(
  cacheKey: string,
  now: number,
): { readonly name: string | null } | undefined {
  const kept = partyNameCache.get(cacheKey)
  if (kept === undefined) return undefined
  if (kept.expires > now) return kept
  partyNameCache.delete(cacheKey)
  return undefined
}

function rememberPartyName(cacheKey: string, name: string | null, now: number): void {
  // Re-inserted, so a name read again counts as the newest.
  partyNameCache.delete(cacheKey)
  partyNameCache.set(cacheKey, { name, expires: now + KEEP_REFERENCE_MS })
  // A Map iterates in insertion order: the first key is the oldest name.
  while (partyNameCache.size > MAX_PARTY_NAMES) {
    const oldest = partyNameCache.keys().next()
    if (oldest.done) break
    partyNameCache.delete(oldest.value)
  }
}

async function loadAggregates(
  scope: ProcurementScopeFilterInput,
  options: {
    readonly includeSuppliers?: boolean
    readonly rankBy?: 'count' | 'value'
    readonly signal?: AbortSignal
    /** D6: the newest disclosure key when the codes in the scope were read (`graphqlQuery`'s `disclosureSeen`). */
    readonly disclosureSeen?: string | null
  } = {},
) {
  const data = await graphqlQuery<unknown>(
    PROCUREMENT_AGGREGATES_QUERY,
    {
      scope,
      topN: TOP_N,
      rankBy: options.rankBy ?? 'count',
      includeAuthorities: true,
      includeSuppliers: options.includeSuppliers ?? true,
      includeCategories: true,
    },
    { operationName: 'ProcurementAggregates', ...(options.signal ? { signal: options.signal } : {}), ...(options.disclosureSeen !== undefined ? { disclosureSeen: options.disclosureSeen } : {}) },
  )
  return procurementAggregatesResponseSchema.parse(data)
}

type PartyDimension = 'authority' | 'supplier'

/**
 * Breakdown buckets intentionally carry stable dimension keys only. Resolve
 * those keys through procurement's own bounded resolver in one GraphQL
 * operation. This keeps the procurement page independent of the unrelated
 * reference/company profile databases and avoids an N+1 request pattern.
 */
async function loadPartyNames(
  aggregates: RawProcurementAggregates,
  signal?: AbortSignal,
): Promise<ReadonlyMap<string, string>> {
  const now = Date.now()
  const names = new Map<string, string>()
  const requested = new Map<string, { readonly dimension: PartyDimension; readonly cui: string }>()

  for (const [dimension, blocks] of [
    ['authority', aggregates.authorities],
    ['supplier', aggregates.suppliers],
  ] as const) {
    for (const block of blocks) {
      for (const bucket of block.buckets ?? []) {
        if (bucket.key === null || isNaturalPersonKey(bucket.key)) continue
        // DA-009, and for contract awards too (owner, 28 November 2026): no supplier is looked up — a company's bucket
        // carries the API's gated name.
        if (dimension === 'supplier') continue
        const cacheKey = `${dimension}:${bucket.key}`
        const kept = cachedPartyName(cacheKey, now)
        if (kept === undefined) {
          requested.set(cacheKey, { dimension, cui: bucket.key })
        } else if (kept.name !== null) {
          names.set(cacheKey, kept.name)
        }
      }
    }
  }

  if (requested.size > 0) {
    const authorityCuis = [...requested.values()]
      .filter((request) => request.dimension === 'authority')
      .map((request) => request.cui)
    const supplierCuis = [...requested.values()]
      .filter((request) => request.dimension === 'supplier')
      .map((request) => request.cui)
    const raw = await graphqlQuery<unknown>(
      PROCUREMENT_PARTY_NAMES_QUERY,
      {
        authorityCuis,
        supplierCuis,
        includeAuthorities: authorityCuis.length > 0,
        includeSuppliers: supplierCuis.length > 0,
      },
      {
      operationName: 'ProcurementPartyNames',
      // Cancelled (a purge, D6) while it waits — for a token or the network — it sends nothing.
      signal,
      },
    )
    const parsed = procurementPartyNamesResponseSchema.parse(raw)
    const resolved = new Map<string, string | null>(
      [...requested.keys()].map((cacheKey) => [cacheKey, null]),
    )
    // Positional correlation, per role: the server returns the NORMALIZED
    // identifier (null when unavailable), so the response cui is not a safe
    // cache key for an input that was formatted differently.
    //
    // `named` only — a spine `placeholder` stores the CUI as its name, and
    // caching that would print a number where a name belongs.
    const cacheNames = (
      labels: ReadonlyArray<{
        readonly canonicalName: string | null
        readonly status: string
      }>,
      sent: readonly string[],
      dimension: 'authority' | 'supplier',
    ): void => {
      labels.forEach((label, index) => {
        const requestedCui = sent[index]
        if (requestedCui === undefined) return
        if (label.status === 'named' && label.canonicalName !== null) {
          resolved.set(`${dimension}:${requestedCui}`, label.canonicalName)
        }
      })
    }
    cacheNames(parsed.authorities ?? [], authorityCuis, 'authority')
    cacheNames(parsed.suppliers ?? [], supplierCuis, 'supplier')
    for (const [cacheKey, name] of resolved) {
      rememberPartyName(cacheKey, name, now)
      if (name !== null) names.set(cacheKey, name)
    }
  }

  // This aggregate's names only: the cache holds other pages' too.
  return names
}

/**
 * A firm's direct purchases as the supplier analysis reads them — served from
 * procurement v3 — with the paying institutions named (the company profile's
 * band, PROC-001). Only that grain is asked: legacy procurement is switched
 * off, and the contract grain abstains.
 */
export async function fetchSupplierDirectAnalyticsLive(cui: string, signal?: AbortSignal, disclosureSeen?: string | null): Promise<ProcurementGrainAnalytics> {
  const [aggregates, divisions] = await Promise.all([
    // Money order; the gate reports what it could actually serve. D6: the scope carries the firm's code.
    loadAggregates(buildScopeFilter({ supplierCui: cui, grain: 'direct_acquisition' }), { includeSuppliers: false, rankBy: 'value', signal, disclosureSeen }),
    loadCpvDivisions(),
  ])
  // A read cancelled meanwhile (a purge, D6) asks nothing more: the names lookup would carry codes from the first round.
  signal?.throwIfAborted()
  const partyNames = new Map(await loadPartyNames(aggregates, signal))
  return mapGrainAnalytics(aggregates, divisions, 'direct_acquisition', partyNames)
}

// ── test hooks ──────────────────────────────────────────────────────────────

/** Reset the module-level caches (unit tests only). */
export function resetProcurementLiveCachesForTests(): void {
  cpvDivisions = createServerMemo<RawProcurementCpvDivision[]>(KEEP_REFERENCE_MS)
  partyNameCache.clear()
  resetProcurementReferenceCacheForTests()
}
