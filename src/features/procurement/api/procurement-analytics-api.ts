import { assertServedUnder, daSupplierReads, disclosureVersion, servedAsPlanned } from './procurement-da-release-status'
import { DA_SUPPLIER_NAME_RENDER_MARGIN_MS, daSupplierNameCache } from './da-supplier-name-cache'
import { markDaSupplierNamed } from '@/lib/da-supplier-name-mark'
import { LEGACY_RECORD_PAGES_HIDDEN } from '../lib/legacy-pages'
import { withoutLeadingZeros } from '../lib/fiscal-code'
import { z } from 'zod'
import { GRAPHQL_INVALID_INPUT_CODE, GraphQLRequestError, graphqlQuery } from '@/lib/graphql/graphql-client'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { readProcurementCutoff } from './procurement-cutoff'
import {
  AXIS_ORDER,
  comparableFromOf,
  POPULATIONS,
  bucketsBetween,
  cpvPath,
  levelOf,
  resolvePeriod,
  scopeValue,
  type Dimension,
  type Query,
  type RecordsSort,
  type ResolvedPeriod,
} from '../lib/analytics-model'
import { procurementAnalyticsKeys } from '../lib/analytics-keys'
import { caReservedSupplierBucket, daSupplierLabel, daSupplierShown, scrubSupplierBucket } from '../lib/withheld-party'
import { caWinnerShown, isCaWinnerCode } from '../lib/contract-award-model'

/**
 * The analytics page's reads. A query compiles to independent reads, each
 * its own request so one refused root cannot erase the answer (the API nulls
 * a whole response for one invalid field), all side by side (the API
 * answers them in parallel, 120–460 ms each):
 *
 * - tier 0, the answer: the figures (the window and the one before it) and
 *   the ranked list or the series the group-by asks for;
 * - tier 1, the context: the firms' concentration, the years since 2018;
 * - tier 2, the names: the spine's labels and the CPV labels for the keys
 *   the answer holds; the counties from the reference read, the localities
 *   from the map's own file.
 *
 * Records are a separate read, on request: the rows the figures count, over
 * the same scope. Every read is pinned to the analysis build the cutoff was
 * read from, so one page never mixes two generations; a build the API no
 * longer serves is refused, and the page starts over from a fresh cutoff.
 * The hooks that hold them are in `use-procurement-analytics.ts`.
 */

const decimal = z
  .union([z.string(), z.number()])
  .nullable()
  .optional()
  .transform((value) => (value === null || value === undefined ? null : Number(value)))

export type Scope = Readonly<Record<string, unknown>>

// ────────────────────────────────────────────────────────────── scopes ──

/** The API scope for a query over some months (none: every month the population has). */
export function scopeOf(query: Query, months: { readonly from: string; readonly to: string } | null): Scope {
  const population = POPULATIONS[query.tip]
  const scope: Record<string, unknown> = { grain: population.grain }
  if (population.recordKind) scope.recordKind = population.recordKind
  if (population.frameworkRole) scope.frameworkRole = population.frameworkRole
  for (const axisId of AXIS_ORDER) {
    const filter = query.filters[axisId]
    const level = filter ? levelOf(axisId, filter.level) : null
    const value = filter?.values[0]
    if (!level || !value) continue
    scope[level.scopeKey] = scopeValue(axisId, level.id, value)
  }
  if (months) {
    scope.from = months.from
    scope.to = months.to
  }
  if (query.titlu) scope.q = query.titlu
  if (query.valoare?.min != null) scope.valueMin = query.valoare.min
  if (query.valoare?.max != null) scope.valueMax = query.valoare.max
  return scope
}

// ──────────────────────────────────────────────────────────────── cutoff ──

export interface AnalyticsCutoff {
  readonly direct: string
  readonly contract: string
  /** The analysis builds the cutoff was read from, per population: each read is pinned to its population's. */
  readonly builds: { readonly direct: string; readonly contract: string }
  /** The pair, as one key: a new build of either starts the page over. */
  readonly build: string
  /** The first award day the contract figures count (the API's `meta.caAwardDayFrom`); null while the API does not say it. */
  readonly contractFloor?: string | null
  /**
   * The direct-purchase disclosure publication (release switch, data, D6 and
   * supplier privacy): a nightly publish can withhold a supplier without
   * moving the analysis build, so every direct-purchase answer is kept under
   * both. Null when it cannot be read.
   */
  readonly disclosure?: string | null
}

/**
 * Each population's newest complete month, from the shared national read
 * (never from a narrow selection), and the build it was read from. A read
 * that fails, fails: without a build the page reads nothing, rather than
 * figures and a list that could come from two generations.
 */
export async function readAnalyticsCutoff(latest: number): Promise<AnalyticsCutoff> {
  const [cutoff, disclosure] = await Promise.all([readProcurementCutoff(latest), disclosureVersion()])
  // A month the national counts cannot date yet: the last complete year's end, never a month the source has not filled.
  return { direct: cutoff.direct ?? `${latest}-12`, contract: cutoff.contract ?? `${latest}-12`, builds: cutoff.builds, build: cutoff.build, contractFloor: cutoff.contractFloor, disclosure }
}

/**
 * The key a population's answers are kept under: its build, and for direct
 * purchases the disclosure publication too (D6 — a withheld supplier
 * disappears within one publish, which the build alone does not follow).
 */
function keptUnder(cutoffs: AnalyticsCutoff | null, population: { readonly cutoff: 'direct' | 'contract' }): string | null {
  const build = cutoffs?.builds[population.cutoff] ?? null
  if (build === null || population.cutoff !== 'direct') return build
  return `${build}|${cutoffs?.disclosure ?? 'unknown'}`
}

/** The API refused a pinned read: its build is no longer the one it serves (a publication since the page read its cutoff). */
export function isStaleBuild(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE && entry.extensions?.field === 'build')
}

// ─────────────────────────────────────────────────────────────── figures ──

const statsSchema = z.object({
  blocks: z.array(
    z.object({
      recordCount: decimal,
      withValueCount: decimal,
      valueAwardedSum: decimal,
      avgValueAwarded: decimal,
      meta: z
        .object({
          answerability: z.string().nullable(),
          provisional: z.boolean().nullable(),
          caveats: z.array(z.string()).nullable(),
          undatedInScope: z.object({ count: decimal, valueRon: decimal }).nullable(),
          disclosureKey: z.string().nullish(),
        })
        .nullable(),
      /** The API's verdict on each money measure: `abstained` where its spend gate withholds it. */
      moneyVerdicts: z.array(z.object({ measure: z.string(), answerability: z.string().nullable() })).nullish(),
    }),
  ),
})

export interface Figures {
  /** Null when the API abstains: unknown, not none. */
  readonly records: number | null
  readonly valued: number
  readonly money: number | null
  readonly average: number | null
  /** `served`, `degraded` (the API answers, with a disclosed gap) or `abstained`. */
  readonly answerability: string | null
  readonly provisional: boolean
  readonly caveats: readonly string[]
  readonly undated: number | null
  readonly undatedMoney: number | null
  /** The spend gate withholds the awarded money here, so nothing is ordered by it (DA-008); undefined: no verdict was served. */
  readonly awardedWithheld?: boolean
}

const STATS_FIELDS =
  'blocks { recordCount withValueCount valueAwardedSum avgValueAwarded meta { answerability provisional caveats undatedInScope { count valueRon } disclosureKey } moneyVerdicts { measure answerability } }'

/** The verdict on the awarded money, when one is served: no verdict is no answer either way. */
function awardedVerdictOf(verdicts: readonly { readonly measure: string; readonly answerability: string | null }[] | null | undefined): { readonly awardedWithheld?: boolean } {
  const awarded = verdicts?.find((verdict) => verdict.measure === 'valueAwardedSum')
  return awarded ? { awardedWithheld: awarded.answerability === 'abstained' } : {}
}

function figuresOf(raw: unknown): Figures | null {
  const block = statsSchema.parse(raw).blocks[0]
  if (!block) return null
  return {
    records: block.recordCount,
    valued: block.withValueCount ?? 0,
    money: block.valueAwardedSum,
    average: block.avgValueAwarded,
    answerability: block.meta?.answerability ?? null,
    provisional: block.meta?.provisional ?? false,
    caveats: block.meta?.caveats ?? [],
    undated: block.meta?.undatedInScope?.count ?? null,
    undatedMoney: block.meta?.undatedInScope?.valueRon ?? null,
    ...awardedVerdictOf(block.moneyVerdicts),
  }
}

/** The D6 state a direct-purchase block was served under, checked against its plan's (like rankings and records): an answer of another publication is never kept. */
function assertDirectServed(scope: Scope, disclosure: string | null, blocks: readonly ({ readonly meta?: { readonly disclosureKey?: string | null } | null } | undefined)[]): void {
  if (scope.grain !== 'direct_acquisition') return
  // A block without its key, or no block at all, cannot be placed in a publication: it fails closed.
  for (const block of blocks) assertServedUnder(disclosure, block?.meta?.disclosureKey)
}

export async function readFigures(scope: Scope, previous: Scope | null, build: string | null, signal: AbortSignal, disclosure: string | null = null) {
  const raw = await graphqlQuery<Record<string, unknown>>(
    `query AnalyticsFigures($now: ProcurementAnalysisScopeInput${previous ? ', $before: ProcurementAnalysisScopeInput' : ''}, $build: String) {
      now: procurementStats(scope: $now, build: $build) { ${STATS_FIELDS} }
      ${previous ? `before: procurementStats(scope: $before, build: $build) { ${STATS_FIELDS} }` : ''}
    }`,
    previous ? { now: scope, before: previous, build } : { now: scope, build },
    { operationName: 'AnalyticsFigures', signal },
  )
  assertDirectServed(scope, disclosure, [statsSchema.parse(raw.now).blocks[0], ...(previous ? [statsSchema.parse(raw.before).blocks[0]] : [])])
  return { now: figuresOf(raw.now), before: previous ? figuresOf(raw.before) : null }
}

/** Only inactive contract tabs share a build and have no prior-period comparison.
 * Direct purchases always go through their own disclosure checks.
 */
export async function readContractTabFigures(awards: Scope, frameworks: Scope, build: string, signal: AbortSignal) {
  if (awards.grain !== 'contract' || awards.recordKind !== 'contract_award' || frameworks.grain !== 'contract' || frameworks.recordKind !== 'framework_agreement') {
    throw new Error('Expected the contract award and framework tabs')
  }
  const raw = await graphqlQuery<Record<string, unknown>>(
    `query AnalyticsContractTabs($awards: ProcurementAnalysisScopeInput!, $frameworks: ProcurementAnalysisScopeInput!, $build: String!) {
      awards: procurementStats(scope: $awards, build: $build) { ${STATS_FIELDS} }
      frameworks: procurementStats(scope: $frameworks, build: $build) { ${STATS_FIELDS} }
    }`,
    { awards, frameworks, build },
    { operationName: 'AnalyticsContractTabs', signal },
  )
  // Parse each tab independently so a malformed block leaves only its own seed absent.
  return (key: 'awards' | 'frameworks') => ({ now: figuresOf(raw[key]), before: null })
}

/** A rejected input on one non-null GraphQL field can erase the request's other results.
 * Recover only those, never after a stale build or a transport, quota or auth failure.
 */
function refusedOnlyIn(error: unknown, alias: string): boolean {
  if (!(error instanceof GraphQLRequestError) || error.timedOut || isStaleBuild(error) || !error.graphQLErrors.length) return false
  return error.graphQLErrors.every((entry) => entry.path?.[0] === alias && ['INVALID_INPUT', 'BAD_USER_INPUT', 'NOT_FOUND'].includes(String(entry.extensions?.code)))
}

export const canRecoverContractTab = (error: unknown, tab: 'awards' | 'frameworks'): boolean => refusedOnlyIn(error, tab === 'awards' ? 'frameworks' : 'awards')

const concentrationSchema = z.array(z.object({ supplierCount: z.number().nullable(), top1Share: decimal, top5Share: decimal, meta: z.object({ disclosureKey: z.string().nullish() }).nullish() }))
const CONCENTRATION_FIELDS = 'supplierCount top1Share top5Share meta { disclosureKey }'

export interface Concentration {
  readonly firms: number | null
  readonly top1: number | null
  readonly top5: number | null
  /** D6 enforced while the release is off: direct purchases' supplier concentration is not served (said, never pending). */
  readonly unavailable?: true
}

export async function readConcentration(scope: Scope, basis: 'count' | 'value', build: string | null, signal: AbortSignal, disclosure: string | null = null): Promise<Concentration | null> {
  // Direct purchases' supplier concentration is refused while D6 is enforced and the release is off: none, not a failure.
  if (scope.grain === 'direct_acquisition' && !(await daSupplierReads()).figures) return { firms: null, top1: null, top5: null, unavailable: true }
  const raw = await graphqlQuery<Record<string, unknown>>(
    // Every argument a variable: a read is told apart by its variables alone (the test store keys on them, TEST-001).
    `query AnalyticsConcentration($s: ProcurementAnalysisScopeInput, $basis: ProcurementConcentrationBasis, $build: String) { c: procurementConcentration(scope: $s, basis: $basis, build: $build) { ${CONCENTRATION_FIELDS} } }`,
    { s: scope, basis, build },
    { operationName: 'AnalyticsConcentration', signal },
  )
  return concentrationOf(raw.c, scope, disclosure)
}

function concentrationOf(raw: unknown, scope: Scope, disclosure: string | null): Concentration | null {
  const block = concentrationSchema.parse(raw)[0]
  assertDirectServed(scope, disclosure, [block])
  return block ? { firms: block.supplierCount, top1: block.top1Share, top5: block.top5Share } : null
}

// ──────────────────────────────────────────────────────── ranked answer ──

const breakdownSchema = z.array(
  z.object({
    rankedBy: z.string().nullable(),
    valueWithheldAssociationSum: decimal,
    buckets: z.array(z.object({ key: z.string().nullable(), kind: z.string(), displayKind: z.string().nullable().optional(), displayName: z.string().nullable().optional(), recordCount: decimal, withValueCount: decimal, valueSum: decimal, shareOfScope: decimal })).nullable(),
    meta: z.object({ disclosureKey: z.string().nullable().optional() }).nullable().optional(),
  }),
)

const BREAKDOWN_FIELDS = 'rankedBy valueWithheldAssociationSum buckets { key kind displayKind displayName recordCount withValueCount valueSum shareOfScope } meta { disclosureKey }'

export interface Bucket {
  readonly key: string | null
  readonly kind: 'top' | 'other' | 'unknown'
  /** D6 on a supplier bucket (`authority | company | natural_person`); absent elsewhere. */
  readonly displayKind?: string | null
  /** DA-009 (PROC-B51G): a direct-purchase company's gated name, the only one shown for it. */
  readonly displayName?: string | null
  readonly count: number
  readonly valued: number | null
  readonly money: number | null
  readonly share: number | null
}

export interface Ranking {
  readonly dimension: Dimension
  readonly rankedBy: 'count' | 'value'
  readonly buckets: readonly Bucket[]
  /** Contract money SEAP publishes per consortium, which no one member holds (supplier rankings only). */
  readonly withheld: number | null
  /** D6 enforced while the release is off: direct purchases' supplier ranking is not served (said, never blank). */
  readonly unavailable?: true
}

function bucketsOf(raw: z.infer<typeof breakdownSchema>[number]): Bucket[] {
  return (raw.buckets ?? []).map((bucket) => ({
    key: bucket.key,
    kind: bucket.kind === 'top' ? 'top' : bucket.kind === 'other' ? 'other' : 'unknown',
    displayKind: bucket.displayKind ?? null,
    displayName: bucket.displayName ?? null,
    count: bucket.recordCount ?? 0,
    valued: bucket.withValueCount,
    money: bucket.valueSum,
    share: bucket.shareOfScope,
  }))
}

export async function readRanking(
  scope: Scope,
  dimension: Dimension,
  topN: number,
  rankBy: 'count' | 'value',
  build: string | null,
  signal: AbortSignal,
  disclosure: string | null = null,
): Promise<Ranking> {
  // Direct purchases' supplier ranking is refused while D6 is enforced and the release is off: said as unavailable.
  if (scope.grain === 'direct_acquisition' && dimension === 'supplier' && !(await daSupplierReads()).figures) {
    return { dimension, rankedBy: rankBy, buckets: [], withheld: null, unavailable: true }
  }
  const raw = await graphqlQuery<Record<string, unknown>>(
    // Every argument a variable: a read is told apart by its variables alone (the test store keys on them, TEST-001).
    `query AnalyticsRanking($s: ProcurementAnalysisScopeInput, $dimension: ProcurementBreakdownDimension!, $topN: Int, $rankBy: ProcurementRankBy, $build: String) { r: procurementBreakdown(scope: $s, dimension: $dimension, topN: $topN, rankBy: $rankBy, build: $build) { ${BREAKDOWN_FIELDS} } }`,
    { s: scope, dimension, topN, rankBy, build },
    { operationName: 'AnalyticsRanking', signal },
  )
  return rankingOf(raw.r, scope, dimension, disclosure)
}

function rankingOf(raw: unknown, scope: Scope, dimension: Dimension, disclosure: string | null): Ranking {
  const block = breakdownSchema.parse(raw)[0]
  // D6: a direct-purchase answer is kept only under the state it was served under; so is a contract supplier ranking that
  // names a firm (owner, 28 November 2026). An empty or groups-only one (an abstention, the reserved groups) names no one.
  const namesFirms = scope.grain !== 'direct_acquisition' && dimension === 'supplier' && (block?.buckets ?? []).some((bucket) => bucket.kind === 'top' && bucket.key !== null && caReservedSupplierBucket(bucket) === null)
  if (scope.grain === 'direct_acquisition' || namesFirms) assertServedUnder(disclosure, block?.meta?.disclosureKey)
  // D6, on both grains (owner, 28 November 2026, for contract awards): an unclassified supplier's CUI never enters the
  // ranking the page keeps and serialises; a contract award's reserved groups keep their keys.
  const buckets = block ? bucketsOf(block) : []
  const scrubbed = dimension === 'supplier' ? buckets.map(scrubSupplierBucket(scope.grain === 'direct_acquisition' ? 'direct' : 'contract')) : buckets
  // The joint awards' money said once: a ranking that carries the `joint` group needs no separate consortium row.
  const joint = scope.grain !== 'direct_acquisition' && dimension === 'supplier' && scrubbed.some((bucket) => caReservedSupplierBucket(bucket) === 'joint')
  return { dimension, rankedBy: block?.rankedBy === 'value' ? 'value' : 'count', buckets: scrubbed, withheld: joint ? null : (block?.valueWithheldAssociationSum ?? null) }
}

/**
 * Direct purchases' ranking by supplier and their concentration, which the API reads from one grouping: wanted in the
 * same turn, they go in one request; wanted alone (a longer list, a retry), each goes as its own. A part the request
 * lost for the other's sake (that one refused, or left by its reader) is read alone.
 */
export function supplierReads(scope: Scope, topN: number, rankBy: 'count' | 'value', build: string | null, disclosure: string | null) {
  type Part = 'r' | 'c'
  type Raw = Record<string, unknown>
  interface Turn {
    readonly signals: Map<Part, AbortSignal>
    raw: Promise<Raw | null> | null
  }
  let turn: Turn | null = null
  /** Both parts in one request, until either's reader leaves; null where each part reads alone: a reader left, or suppliers' figures are not served (each says so itself). */
  const together = async (signals: readonly AbortSignal[]): Promise<Raw | null> => {
    const { figures } = await daSupplierReads()
    if (!figures || signals.some((signal) => signal.aborted)) return null
    const left = new AbortController()
    let leave = (_event: Event) => {}
    // One reader leaving ends the request, and the part still wanted reads alone. All leaving at once (a render's
    // deadline) is no departure: the request then fails as a read alone does. Whichever comes first counts.
    const departure = new Promise<null>((resolve) => {
      leave = (event) => {
        if (signals.some((signal) => !signal.aborted)) resolve(null)
        left.abort((event.target as AbortSignal).reason)
      }
    })
    for (const signal of signals) signal.addEventListener('abort', leave, { once: true })
    const request = graphqlQuery<Raw>(
      // Every argument a variable: a read is told apart by its variables alone (the test store keys on them, TEST-001).
      `query AnalyticsSuppliers($s: ProcurementAnalysisScopeInput, $topN: Int, $rankBy: ProcurementRankBy, $basis: ProcurementConcentrationBasis, $build: String) { r: procurementBreakdown(scope: $s, dimension: supplier, topN: $topN, rankBy: $rankBy, build: $build) { ${BREAKDOWN_FIELDS} } c: procurementConcentration(scope: $s, basis: $basis, build: $build) { ${CONCENTRATION_FIELDS} } }`,
      { s: scope, topN, rankBy, basis: rankBy, build },
      { operationName: 'AnalyticsSuppliers', signal: left.signal },
    )
    try {
      return await Promise.race([request, departure])
    } finally {
      for (const signal of signals) signal.removeEventListener('abort', leave)
    }
  }
  const read = async <T>(part: Part, signal: AbortSignal, readAlone: () => Promise<T>, answerOf: (raw: Raw) => T): Promise<T> => {
    const alone = () => {
      signal.throwIfAborted()
      return readAlone()
    }
    // The same part asked again in one turn is a read of its own.
    if (turn?.signals.has(part)) return alone()
    const mine = (turn ??= { signals: new Map(), raw: null })
    mine.signals.set(part, signal)
    // The page asks for both at once: once this turn is over, the other part is here or is not wanted.
    await Promise.resolve()
    if (turn === mine) turn = null
    if (mine.signals.size < 2) return alone()
    mine.raw ??= together([...mine.signals.values()])
    const raw = await mine.raw.catch((error: unknown) => {
      if (refusedOnlyIn(error, part === 'r' ? 'c' : 'r')) return null
      throw error
    })
    return raw === null ? alone() : answerOf(raw)
  }
  return {
    ranking: (signal: AbortSignal) =>
      read('r', signal, () => readRanking(scope, 'supplier', topN, rankBy, build, signal, disclosure), (raw) => rankingOf(raw.r, scope, 'supplier', disclosure)),
    concentration: (signal: AbortSignal) => read('c', signal, () => readConcentration(scope, rankBy, build, signal, disclosure), (raw) => concentrationOf(raw.c, scope, disclosure)),
  }
}

const seriesSchema = z.array(z.object({ points: z.array(z.object({ bucket: z.string(), value: decimal })).nullable(), meta: z.object({ disclosureKey: z.string().nullish() }).nullish() }))

export interface Point {
  readonly bucket: string
  readonly count: number | null
  readonly money: number | null
}

/** A series of counts and money by bucket, every bucket of the scope's months: the API leaves out an empty one, which is a zero, not a gap. */
export async function readSeries(scope: Scope, bucket: 'year' | 'quarter' | 'month', withMoney: boolean, build: string | null, signal: AbortSignal, disclosure: string | null = null): Promise<readonly Point[]> {
  const raw = await graphqlQuery<Record<string, unknown>>(
    `query AnalyticsSeries($s: ProcurementAnalysisScopeInput, $build: String) {
      n: procurementSeries(scope: $s, bucket: ${bucket}, measure: recordCount, build: $build) { points { bucket value } meta { disclosureKey } }
      ${withMoney ? `v: procurementSeries(scope: $s, bucket: ${bucket}, measure: valueAwardedSum, build: $build) { points { bucket value } meta { disclosureKey } }` : ''}
    }`,
    { s: scope, build },
    { operationName: 'AnalyticsSeries', signal },
  )
  assertDirectServed(scope, disclosure, [seriesSchema.parse(raw.n)[0], ...(withMoney ? [seriesSchema.parse(raw.v)[0]] : [])])
  const counts = new Map((seriesSchema.parse(raw.n)[0]?.points ?? []).map((point) => [point.bucket, point.value]))
  const money = new Map((withMoney ? (seriesSchema.parse(raw.v)[0]?.points ?? []) : []).map((point) => [point.bucket, point.value]))
  const keys = typeof scope.from === 'string' && typeof scope.to === 'string' ? bucketsBetween(scope.from, scope.to, bucket) : [...counts.keys()]
  return keys.map((key) => ({ bucket: key, count: counts.get(key) ?? 0, money: withMoney ? (money.get(key) ?? (counts.has(key) ? null : 0)) : null }))
}

// ───────────────────────────────────────────────────────────────── names ──

/** A DA supplier's latest record, read for the supplier as the API serves it there: a company's name, a masked name, a code (D6). */
const daSupplierKindSchema = z.object({ items: z.array(z.object({ supplier: z.object({ cui: z.string().nullable(), name: z.string().nullable().optional(), displayKind: z.string().nullable().optional() }) })), meta: z.object({ disclosureKey: z.string().nullable().optional() }).nullable().optional() })

const namesSchema = z.object({
  labels: z.array(z.object({ cui: z.string().nullable(), canonicalName: z.string().nullable(), status: z.string() })).optional(),
  cpv: z.array(z.object({ cpvCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string().nullable() })).optional(),
})

export interface Names {
  readonly orgs: ReadonlyMap<string, string>
  readonly cpv: ReadonlyMap<string, { readonly ro: string | null; readonly en: string | null }>
  /**
   * Direct-purchase suppliers the address names that the API shows (D6), by code: the name the API serves on the
   * supplier's own latest record (a company's, or a masked person's), the code for a company served without a name,
   * and '' for a supplier the API shows by its code alone (step 2).
   */
  readonly daSuppliers: ReadonlyMap<string, string>
  /** Contract suppliers the address names, by code, as `readCaSupplierNames` reads them in the browser. No entry, no name. */
  readonly caSuppliers?: ReadonlyMap<string, string>
}

/** At most this many direct-purchase suppliers named by their own records (a filter holds one). */
const DA_SUPPLIER_NAMES = 4

/** Whether an answer was served under the plan's publication (`assertServedUnder`), as a yes or no. */
function servedUnderPlan(planned: string | null, served: unknown): boolean {
  try {
    assertServedUnder(planned, typeof served === 'string' ? served : null)
    return true
  } catch {
    return false
  }
}

/**
 * The names the page shows: institutions' from the registry spine, CPV codes'
 * labels, and a direct-purchase supplier the address gives only as its own
 * latest purchase serves it (owner, 1 December 2026), never from the registry
 * (DA-009). That name is kept only under the publication it was planned under
 * (D6): each answer's own `meta.disclosureKey` must be the plan's, and the
 * publication is also asked afresh after the read — a publish in between drops
 * the names rather than keep them under the old key.
 *
 * On the server, what this returns for a supplier is kept five minutes under
 * the planned publication (owner, 5 December 2026: `da-supplier-name-cache.ts`),
 * and a later render reads only the suppliers it does not hold; the fresh check
 * runs either way, and a name from memory is given only with a render's margin
 * still left on its window.
 */
export async function readNames(cuis: readonly string[], codes: readonly string[], signal: AbortSignal, daSuppliers: readonly string[] = [], disclosure: string | null = null, disclosureSeen?: string | null): Promise<Names> {
  // A render past its budget reads nothing, names from memory included (as the read itself would fail).
  signal.throwIfAborted()
  // A DA supplier the address names is named by its own latest record, as the API serves it there (DA-009, 1 December 2026).
  const asked = disclosure === null ? [] : daSuppliers.slice(0, DA_SUPPLIER_NAMES)
  const kept = disclosure === null ? null : daSupplierNameCache()
  // A monotonic clock: a step of the system clock cannot stretch a name's window.
  const now = performance.now()
  const hits = new Map<string, { readonly name: string | null; readonly expires: number }>()
  for (const cui of asked) {
    // Held only with a render's margin still left on it: one nearer its end is read again.
    const hit = kept?.get(disclosure!, cui, now + DA_SUPPLIER_NAME_RENDER_MARGIN_MS)
    if (hit) hits.set(cui, hit)
  }
  const missing = asked.filter((cui) => !hits.has(cui))
  const raw =
    cuis.length > 0 || codes.length > 0 || missing.length > 0
      ? await graphqlQuery<Record<string, unknown>>(
          `query AnalyticsNames($cuis: [String!]!, $codes: [String!]!, $withOrgs: Boolean!, $withCpv: Boolean!${missing.map((_, index) => `, $da${index}: String!`).join('')}) {
      labels: organizationLabels(cuis: $cuis) @include(if: $withOrgs) { cui canonicalName status }
      cpv: procurementCpvCodes(codes: $codes) @include(if: $withCpv) { cpvCode labelRo labelEn }
      ${missing.map((_, index) => `da${index}: procurementRecords(scope: { grain: direct_acquisition, supplierCui: $da${index} }, sort: date_desc, page: 1, pageSize: 1) { items { supplier { cui name displayKind } } meta { disclosureKey } }`).join('\n      ')}
    }`,
          { cuis: cuis.slice(0, 250), codes: codes.slice(0, 200), withOrgs: cuis.length > 0, withCpv: codes.length > 0, ...Object.fromEntries(missing.map((cui, index) => [`da${index}`, cui])) },
          // D6: the ranked keys sent were read under the newest key the caller saw then; a newer one since, nothing is sent.
          { operationName: 'AnalyticsNames', signal, disclosureSeen },
        )
      : {}
  const parsed = namesSchema.parse(raw)
  const orgs = new Map<string, string>()
  for (const label of parsed.labels ?? []) if (label.cui && label.canonicalName && label.status === 'named') orgs.set(label.cui, label.canonicalName)
  // What this read says of each supplier it asked: a name, '' (shown by its code alone) or null (no name).
  const read = new Map<string, string | null>()
  missing.forEach((cui, index) => {
    const page = daSupplierKindSchema.safeParse(raw[`da${index}`] ?? { items: [] })
    // D6: only from an answer served under the planned publication (its own `meta.disclosureKey`, API doc 10). A missing answer has no key: not read.
    if (!page.success || !servedUnderPlan(disclosure, page.data.meta?.disclosureKey)) return
    // Shown by the API's own word on its record (a company, a masked name, a code), by the API's code form (a supplier scope on a withheld code matches nothing).
    const supplier = page.data.items[0]?.supplier
    const shown = supplier?.cui && withoutLeadingZeros(supplier.cui) === withoutLeadingZeros(cui) ? daSupplierShown({ displayKind: supplier.displayKind, name: supplier.name, code: supplier.cui }) : null
    read.set(cui, shown ? (shown.kind === 'company' ? (shown.name ?? cui) : shown.kind === 'masked' ? shown.name : '') : null)
  })
  const cpv = new Map<string, { ro: string | null; en: string | null }>()
  for (const code of parsed.cpv ?? []) cpv.set(code.cpvCode, { ro: code.labelRo, en: code.labelEn })
  const current = asked.length > 0 && (await disclosureVersion({ fresh: true }).catch(() => null)) === disclosure
  if (!current) return { orgs, cpv, daSuppliers: new Map<string, string>() }
  // Kept only once the publication is confirmed current: what was just returned, nothing else.
  for (const [cui, name] of read) kept?.set(disclosure!, cui, name, now)
  const daSuppliersNamed = new Map<string, string>()
  // A name from memory is given only with a render's margin still left on its window, however long the reads above took:
  // the document that carries it is finished inside the five minutes.
  const returning = performance.now()
  for (const cui of asked) {
    const hit = hits.get(cui)
    const name = hit ? (hit.expires > returning + DA_SUPPLIER_NAME_RENDER_MARGIN_MS ? hit.name : null) : read.get(cui)
    if (name !== undefined && name !== null) daSuppliersNamed.set(cui, name)
  }
  // A name from memory is a decision to name, as `daSupplierShown` marks a read one: the render is kept by no cache (§24.5).
  if (daSuppliersNamed.size > 0) markDaSupplierNamed()
  return { orgs, cpv, daSuppliers: daSuppliersNamed }
}

/** A contract winner's summary, read for the winner as the API serves it (D6). */
const caSupplierSchema = z.object({
  disclosureKey: z.string().nullable().optional(),
  winner: z.object({ displayKind: z.string(), fiscalCode: z.string().nullable(), name: z.string().nullable(), disclosed: z.boolean().nullable() }).nullable().optional(),
})

/**
 * The contract suppliers the address names, by the name each one's own winner
 * summary serves (owner, 1 December 2026), for its own code, whatever its
 * `disclosed` (the direct purchases' gate, not the name's): a company's name or
 * a masked person's masked name. The summary's key is compared with the plan
 * (`servedAsPlanned`) but never given to the D6 key watch, which follows the
 * direct purchases alone (as every contract-award read), and the publication
 * is read afresh after. Read in the browser only, apart from the page's other names: the summary scans the
 * winner's awards (PROC-004 bounds those scans on the server), and a code with
 * no published award is refused, which here costs that name alone.
 */
export async function readCaSupplierNames(codes: readonly string[], disclosure: string, signal: AbortSignal): Promise<ReadonlyMap<string, string>> {
  const asked = codes.filter(isCaWinnerCode).slice(0, DA_SUPPLIER_NAMES)
  const named = new Map<string, string>()
  if (asked.length === 0) return named
  const raw = await graphqlQuery<Record<string, unknown>>(
    `query AnalyticsContractSupplierNames(${asked.map((_, index) => `$ca${index}: String!`).join(', ')}) {
      ${asked.map((_, index) => `ca${index}: procurementContractAwardWinnerSummary(winnerFiscalCode: $ca${index}) { disclosureKey winner { displayKind fiscalCode name disclosed } }`).join('\n      ')}
    }`,
    Object.fromEntries(asked.map((cui, index) => [`ca${index}`, cui])),
    { operationName: 'AnalyticsContractSupplierNames', signal },
  ).catch(() => null)
  if (!raw) return named
  asked.forEach((cui, index) => {
    const summary = caSupplierSchema.safeParse(raw[`ca${index}`] ?? {})
    if (!summary.success || !servedAsPlanned(disclosure, summary.data.disclosureKey)) return
    const winner = summary.data.winner
    // Only the asked code's own winner, with the name the API serves for it; anything else keeps the code label.
    if (!winner || !winner.fiscalCode || withoutLeadingZeros(winner.fiscalCode) !== withoutLeadingZeros(cui)) return
    const shown = caWinnerShown(winner)
    // The names view decides first (server ca-records.ts `toCaWinner`): a hidden or unknown winner comes back withheld.
    // `disclosed` only says whether the code is also in the direct purchases' gate: a company outside it (seen only in
    // awards, owner 25 November 2026) is served with the view's name, as its winner page shows it.
    if ((shown.kind === 'company' || shown.kind === 'masked') && shown.name) named.set(cui, shown.name)
  })
  if (named.size === 0) return named
  return (await disclosureVersion({ fresh: true }).catch(() => null)) === disclosure ? named : new Map<string, string>()
}

const divisionsSchema = z.object({ procurementCpvDivisions: z.array(z.object({ divisionCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string() })) })

/** Every CPV division's name in both languages (the client's own list names nine). */
export async function readCpvDivisions(signal?: AbortSignal): Promise<ReadonlyMap<string, { readonly ro: string | null; readonly en: string | null }>> {
  const raw = await graphqlQuery<unknown>(`query AnalyticsCpvDivisions { procurementCpvDivisions { divisionCode labelRo labelEn } }`, {}, { operationName: 'AnalyticsCpvDivisions', signal })
  return new Map(divisionsSchema.parse(raw).procurementCpvDivisions.map((division) => [division.divisionCode, { ro: division.labelRo, en: division.labelEn }]))
}

const resolveSchema = z.object({ procurementResolve: z.array(z.object({ value: z.string(), label: z.string() })) })

/** Up to eight CPV codes whose name holds the words. */
export async function readCpvMatches(term: string, signal?: AbortSignal): Promise<readonly { readonly value: string; readonly label: string }[]> {
  const raw = await graphqlQuery<unknown>(`query AnalyticsCpvSearch($q: String!) { procurementResolve(dim: cpv, q: $q, limit: 8) { value label } }`, { q: term }, { operationName: 'AnalyticsCpvSearch', signal })
  return resolveSchema.parse(raw).procurementResolve
}

// ─────────────────────────────────────────────────────────────── records ──

export interface RecordRow {
  readonly id: string
  /**
   * The record's page: a direct purchase's; a contract award's (`/procurement/contract-awards/$id`), when the API has its
   * details; a framework's legacy page, null while those are hidden (PROC-001, `legacy-pages.ts`).
   */
  readonly href: string | null
  /** The record's title, or its display title (a contract's, from the production database); null when neither is published. */
  readonly title: string | null
  /**
   * A contract award the figures count whose published record the current release no longer holds (the API's
   * `detailsAvailable: false`, procurement-da-api 30 November 2026): its title, buyer and winner are not known yet; its
   * date, value and category are the build's.
   */
  readonly detailsPending?: true
  readonly authority: { readonly cui: string | null; readonly name: string | null }
  /**
   * `withheld`: D6 — a direct acquisition's supplier the API does not serve as a company (release 1): no name, no code.
   * `displayKind`: a contract's supplier, how the API serves it (`company`, `person_masked`, `code_only`; null when it names
   * none), so a list can say it as the award's page does.
   */
  readonly supplier: { readonly cui: string | null; readonly name: string | null; readonly withheld?: true; readonly displayKind?: string | null }
  /** The money the figures count for this record; null when it adds none (no checked value, or a consortium's other members). */
  readonly value: number | null
  readonly date: string | null
}

const partySchema = z.object({ cui: z.string().nullable(), name: z.string().nullable(), displayName: z.string().nullable(), displayKind: z.string().nullable().optional() })
const recordsSchema = z.object({
  total: z.string().nullable(),
  items: z.array(
    z.object({
      id: z.string(),
      date: z.string().nullable(),
      title: z.string().nullable(),
      displayTitle: z.object({ text: z.string() }).nullable(),
      /** A direct acquisition's name while its title is withheld (release 1); null otherwise. */
      cpvLabel: z.string().nullable().optional(),
      authority: partySchema,
      supplier: partySchema,
      valueRon: z.string().nullable(),
      /** A contract's: whether its title and parties come from the published records (null on other grains). */
      detailsAvailable: z.boolean().nullable().optional(),
    }),
  ),
  meta: z.object({ answerability: z.string(), disclosureKey: z.string().nullable().optional() }),
})

export interface Records {
  readonly rows: readonly RecordRow[]
  /** The figures' own count of the same scope; null when they abstain. */
  readonly total: number | null
  /** The figures abstain for this scope: there is no list to show. */
  readonly abstained: boolean
  /** The API refused the value order (its spend gate withholds this scope's money), so the rows come newest first. */
  readonly valueOrderWithheld?: boolean
}

/**
 * The API refuses a value order where its spend gate withholds the money
 * (`INVALID_INPUT` on `sort`): an order by a withheld value would give the
 * value away.
 */
function isValueOrderRefused(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === GRAPHQL_INVALID_INPUT_CODE && entry.extensions?.field === 'sort')
}

/** The API's schema does not know `detailsAvailable` yet: its validation refuses the query whole, every error naming the field. */
function isDetailsFieldRefused(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.length > 0 && error.graphQLErrors.every((entry) => /^Cannot query field "detailsAvailable"/u.test(entry.message))
}

/** A label that says something: a blank one is no label, so the next one stands in. */
function textOf(value: string | null | undefined): string | null {
  const text = value?.trim()
  return text ? text : null
}

export const RECORDS_PAGE = 25
/** The API pages a list up to its 10,000th row. */
export const RECORDS_WINDOW = 10_000

export { defaultRecordsSort, type RecordsSort } from '../lib/analytics-model'

/**
 * A page of the records the figures count: the same scope, the same build, the rows one by one. `pageSize` is the
 * page's own (25) unless a shorter list asks for fewer, as the front door's largest contracts do.
 */
export async function readRecords(scope: Scope, build: string | null, sort: RecordsSort, page: number, signal: AbortSignal, disclosure: string | null = null, pageSize: number = RECORDS_PAGE): Promise<Records> {
  try {
    return await readRecordsSorted(scope, build, sort, page, signal, disclosure, pageSize)
  } catch (error) {
    // The money is withheld here: the list comes newest first instead, and says so.
    if (sort !== 'value_desc' || !isValueOrderRefused(error)) throw error
    return { ...(await readRecordsSorted(scope, build, 'date_desc', page, signal, disclosure, pageSize)), valueOrderWithheld: true }
  }
}

async function readRecordsSorted(scope: Scope, build: string | null, sort: RecordsSort, page: number, signal: AbortSignal, disclosure: string | null, pageSize: number): Promise<Records> {
  const direct = scope.grain === 'direct_acquisition'
  // Its own deadline: a list the API cannot answer in time fails here, as a read, with the reason said.
  const deadline = withDeadline(signal, 9_000)
  // Only a contract award's list asks whether its details are published: the other lists never need it.
  const award = scope.grain === 'contract' && scope.recordKind === 'contract_award'
  const ask = (details: boolean) =>
    graphqlQuery<Record<string, unknown>>(
      // Every argument a variable: a read is told apart by its variables alone (the test store keys on them, TEST-001).
      `query AnalyticsRecords($s: ProcurementAnalysisScopeInput!, $build: String, $sort: ProcurementRecordsSort, $page: Int, $pageSize: Int) { l: procurementRecords(scope: $s, build: $build, sort: $sort, page: $page, pageSize: $pageSize) { total items { id date title displayTitle { text } cpvLabel authority { cui name displayName displayKind } supplier { cui name displayName displayKind } valueRon${details ? ' detailsAvailable' : ''} } meta { answerability disclosureKey } } }`,
      { s: scope, build, sort, page, pageSize },
      { operationName: 'AnalyticsRecords', auth: page > 1 ? 'gated' : 'none', signal: deadline },
    )
  let raw: Record<string, unknown>
  try {
    raw = await ask(award)
  } catch (error) {
    // An API from before the field (a client deployed first): the list as before, nothing linked, nothing pending.
    if (!award || !isDetailsFieldRefused(error)) throw error
    raw = await ask(false)
  }
  const list = recordsSchema.parse(raw.l)
  // D6: a direct-purchase page is kept only under the state it was served under.
  if (direct) assertServedUnder(disclosure, list.meta.disclosureKey)
  return {
    total: list.total === null ? null : Number(list.total),
    abstained: list.meta.answerability === 'abstained',
    rows: list.items.map((item) => {
      // D6, whatever the release flag says: a direct-purchase supplier is said only as the API serves it.
      const shown = direct ? daSupplierShown({ displayKind: item.supplier.displayKind, name: item.supplier.name, code: item.supplier.cui }) : null
      // A contract award links to its own page when the API has its details: the page reads the same published record.
      return {
      id: item.id,
      href: direct
        ? `/procurement/direct-acquisitions/${item.id}`
        : award
          ? item.detailsAvailable === true
            ? // As the router writes it (the buyer page's links): the id's colons stay as they are.
              `/procurement/contract-awards/${encodeURIComponent(item.id).replace(/%3A/giu, ':')}`
            : null
          : LEGACY_RECORD_PAGES_HIDDEN
            ? null
            : `/procurement/contracts/${item.id}`,
      ...(award && item.detailsAvailable === false ? { detailsPending: true as const } : {}),
      title: textOf(item.title) ?? textOf(item.displayTitle?.text) ?? textOf(item.cpvLabel) ?? null,
      authority: { cui: item.authority.cui, name: item.authority.displayName ?? item.authority.name },
      supplier: !direct
        ? { cui: item.supplier.cui, name: item.supplier.displayName ?? item.supplier.name, displayKind: item.supplier.displayKind ?? null }
        : shown === null
          ? { cui: null, name: null, withheld: true }
          : { cui: shown.code, name: shown.kind === 'company' ? (item.supplier.displayName ?? item.supplier.name) : daSupplierLabel(shown) },
      value: item.valueRon === null ? null : Number(item.valueRon),
      date: item.date,
      }
    }),
  }
}

// ──────────────────────────────────────────────────────────────── the plan ──

/** One read of the answer: its cache key, whether it runs, and the read itself. */
export interface PlannedRead<T> {
  readonly key: readonly unknown[]
  readonly enabled: boolean
  readonly read: (signal: AbortSignal) => Promise<T>
}

export interface AnswerPlan {
  readonly period: ResolvedPeriod | null
  readonly scopes: { readonly now: Scope | null; readonly before: Scope | null; readonly years: Scope | null }
  /** A firm's own selection has no firms to concentrate. */
  readonly supplierFixed: boolean
  readonly dimension: Dimension | null
  readonly figures: PlannedRead<{ readonly now: Figures | null; readonly before: Figures | null }>
  readonly concentration: PlannedRead<Concentration | null>
  readonly ranking: PlannedRead<Ranking>
  readonly series: PlannedRead<readonly Point[]>
  readonly years: PlannedRead<readonly Point[]>
}

/**
 * The reads a query makes once the cutoff is known, the same in the browser
 * and in the route's loader: the loader reads them on the server and the
 * page's queries start from what it read, under the same keys.
 */
export function planAnswer(query: Query, cutoffs: AnalyticsCutoff | null, options: { readonly topN: number; readonly years: boolean }): AnswerPlan {
  const population = POPULATIONS[query.tip]
  const cutoff = cutoffs ? cutoffs[population.cutoff] : null
  const period = cutoff ? resolvePeriod(query.period, cutoff) : null
  const build = cutoffs?.builds[population.cutoff] ?? null
  const kept = keptUnder(cutoffs, population)
  const now = period ? scopeOf(query, period) : null
  // The window before is compared only where the population compares: direct purchases, never before 2018.
  const firstYear = comparableFromOf(population, cutoffs?.contractFloor)
  const comparable = period !== null && population.changes && period.previous.from >= `${firstYear}-01`
  const before = period && comparable ? scopeOf(query, period.previous) : null
  const yearsScope = cutoff ? scopeOf(query, { from: `${firstYear}-01`, to: cutoff }) : null
  const group = query.dupa
  const moneyAllowed = population.money !== 'none'
  const rankBy: 'count' | 'value' = query.masura === 'numar' || !moneyAllowed ? 'count' : 'value'
  const perResident = query.masura === 'locuitor'
  const dimension = group.axis === 'timp' || group.axis === 'inregistrari' ? null : (levelOf(group.axis, group.level)?.dimension ?? null)
  // Per resident ranks all 42 counties, then divides: the top 25 by lei is not the top 25 per resident.
  const topN = perResident ? 50 : dimension === 'buyerSiruta' || dimension === 'supplierSiruta' ? Math.min(options.topN, 100) : options.topN
  const supplierFixed = Boolean(query.filters.furnizor)
  const bucket = group.axis === 'timp' ? group.bucket : null
  const suppliers = now && population.cutoff === 'direct' && dimension === 'supplier' && !supplierFixed ? supplierReads(now, topN, rankBy, build, cutoffs?.disclosure ?? null) : null
  return {
    period,
    scopes: { now, before, years: yearsScope },
    supplierFixed,
    dimension,
    figures: { key: procurementAnalyticsKeys.figures(now!, before, kept), enabled: now !== null, read: (signal) => readFigures(now!, before, build, signal, cutoffs?.disclosure ?? null) },
    concentration: { key: procurementAnalyticsKeys.concentration(now!, rankBy, kept), enabled: now !== null && !supplierFixed, read: (signal) => suppliers?.concentration(signal) ?? readConcentration(now!, rankBy, build, signal, cutoffs?.disclosure ?? null) },
    // A contract supplier ranking names firms under D6 too (owner, 28 November 2026): kept under the publication as well as the build.
    ranking: { key: procurementAnalyticsKeys.ranking(now!, dimension, topN, rankBy, dimension === 'supplier' && population.cutoff !== 'direct' && kept !== null ? `${kept}|${cutoffs?.disclosure ?? 'unknown'}` : kept), enabled: now !== null && dimension !== null, read: (signal) => suppliers?.ranking(signal) ?? readRanking(now!, dimension!, topN, rankBy, build, signal, cutoffs?.disclosure ?? null) },
    series: { key: procurementAnalyticsKeys.series(now!, bucket, moneyAllowed, kept), enabled: now !== null && bucket !== null, read: (signal) => readSeries(now!, bucket ?? 'month', moneyAllowed, build, signal, cutoffs?.disclosure ?? null) },
    years: { key: procurementAnalyticsKeys.years(yearsScope, moneyAllowed, kept), enabled: yearsScope !== null && options.years, read: (signal) => readSeries(yearsScope!, 'year', moneyAllowed, build, signal, cutoffs?.disclosure ?? null) },
  }
}

/** A page of the records, planned as the answer's reads are: the figures' own scope and build. */
export function planRecords(query: Query, cutoffs: AnalyticsCutoff | null, sort: RecordsSort, page: number): PlannedRead<Records> {
  const cutoff = cutoffs ? cutoffs[POPULATIONS[query.tip].cutoff] : null
  const period = cutoff ? resolvePeriod(query.period, cutoff) : null
  const scope = period ? scopeOf(query, period) : null
  const build = cutoffs?.builds[POPULATIONS[query.tip].cutoff] ?? null
  return {
    key: procurementAnalyticsKeys.records(scope, keptUnder(cutoffs, POPULATIONS[query.tip]), sort, page),
    enabled: scope !== null,
    read: (signal) => readRecords(scope!, build, sort, page, signal, cutoffs?.disclosure ?? null),
  }
}

/** The CUIs and CPV codes whose names the page shows: the filters' values and the ranked keys, sorted, each once. */
export interface NameKeys {
  readonly orgs: readonly string[]
  readonly cpv: readonly string[]
  /** Direct-purchase suppliers named only by their own direct purchases (D6). */
  readonly daSuppliers?: readonly string[]
  /** The question is about direct purchases: its names (a DA ranking's included) follow the direct-purchase cache rules (D6). */
  readonly direct?: boolean
  /** The disclosure publication those names were read under: a new one reads them afresh (D6). */
  readonly disclosure?: string | null
}

export function nameKeys(query: Query, rankings: readonly (Ranking | undefined)[], disclosure: string | null = null): NameKeys {
  const direct = POPULATIONS[query.tip].grain === 'direct_acquisition'
  const orgs: string[] = []
  const cpv: string[] = []
  const daSuppliers: string[] = []
  const furnizor = query.filters.furnizor?.values ?? []
  const suppliers = new Set(furnizor.map(withoutLeadingZeros))
  // D6: a buyer code that is also the direct purchases' supplier asked for — as the API compares codes (`withoutLeadingZeros`) — is not named from the registry (the chip says „Instituția cu CUI").
  // On every tab since contract suppliers follow the same rule (owner, 28 November 2026).
  if (query.filters.cumparator) orgs.push(...query.filters.cumparator.values.filter((cui) => !suppliers.has(withoutLeadingZeros(cui))))
  // D6: a supplier the address names is named, for direct purchases, only by its own direct purchases — and only under a known
  // publication, which the names are kept under. A contract award's supplier is never named through the registry (owner,
  // 28 November 2026): its chip says its code.
  if (direct && disclosure !== null) daSuppliers.push(...furnizor)
  // The category and each step of its path, which the head shows over the headline.
  if (query.filters.cpv) cpv.push(...query.filters.cpv.values.flatMap((value) => cpvPath(value).map((step) => step.padEnd(8, '0'))))
  for (const ranking of rankings) {
    if (!ranking) continue
    for (const bucket of ranking.buckets) {
      if (!bucket.key || bucket.kind !== 'top') continue
      // DA-009, and for contract awards too (owner, 28 November 2026): no supplier is looked up — its bucket carries the API's gated name.
      if (ranking.dimension === 'authority') orgs.push(bucket.key)
      if (ranking.dimension.startsWith('cpv')) cpv.push(bucket.key)
    }
  }
  return { orgs: [...new Set(orgs)].sort(), cpv: [...new Set(cpv)].sort(), daSuppliers: [...new Set(daSuppliers)].sort(), disclosure, direct }
}

/** The names read, planned: nothing to name reads nothing. */
export function planNames(keys: NameKeys, disclosureSeen?: string | null): PlannedRead<Names> {
  const daSuppliers = keys.daSuppliers ?? []
  return {
    // Direct-purchase names belong to the disclosure publication they were read under (D6).
    // The question's population is in the key: a direct-purchase question's names keep the direct-purchase cache rules alone.
    key: [...procurementAnalyticsKeys.names(keys.orgs, keys.cpv, daSuppliers, daSuppliers.length > 0 ? (keys.disclosure ?? 'unknown') : null), keys.direct === true],
    enabled: keys.orgs.length > 0 || keys.cpv.length > 0 || daSuppliers.length > 0,
    read: (signal) => readNames(keys.orgs, keys.cpv, signal, daSuppliers, keys.disclosure ?? null, disclosureSeen),
  }
}
