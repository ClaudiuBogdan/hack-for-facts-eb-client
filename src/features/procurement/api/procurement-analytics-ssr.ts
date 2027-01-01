import { hashKey } from '@tanstack/react-query'
import { env } from '@/config/env'
import { newestKey } from '@/lib/disclosure-key'
import { createInFlightCap, perPodInFlight } from '@/lib/ssr/in-flight-cap'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { SIDE_READ_DEADLINE_MS } from '@/lib/ssr/side-read'
import { createServerMemo } from '@/lib/ssr/server-memo'
import type { AnalyticsSeed } from '../hooks/use-procurement-analytics'
import { procurementAnalyticsKeys } from '../lib/analytics-keys'
import { analyticsSearchOf, cpvKey, POPULATION_ORDER, POPULATIONS, populationQuestion, queryOf, recordsViewOf, recordsViewSearch, repaired, urlSearchOf } from '../lib/analytics-model'
import type { PopulationId } from '../lib/analytics-model'
import { homeYear } from '../lib/home-model'
import {
  canRecoverContractTab,
  isStaleBuild,
  nameKeys,
  planAnswer,
  planNames,
  planRecords,
  readAnalyticsCutoff,
  readContractTabFigures,
  readCpvDivisions,
  type AnalyticsCutoff,
  type Names,
  type PlannedRead,
  type Ranking,
} from './procurement-analytics-api'
import { forgetProcurementCutoff, untilAborted } from './procurement-cutoff'
import { fetchProcurementGeographyOptions } from './procurement-reference-api'
import { canReadLaterPagesNow } from '@/components/auth/use-paging-gate'

/**
 * The analytics page's server reads, for the route loader only.
 *
 * The cutoff first (every read's months hang on it, and every read is pinned
 * to the analysis build it was read from), then the answer's reads side by
 * side — the figures, the concentration, the ranking or the series or the
 * records' first page, the years — and the names of what they
 * hold. No question is kept in the process (D6): each render reads afresh,
 * and only the CDN keeps the page. The one exception is a direct-purchase
 * supplier's name, kept five minutes under its publication
 * (`da-supplier-name-cache.ts`).
 * They seed the page's queries under the keys the browser plans (see
 * `planAnswer`), so the document carries the answer and the browser reads
 * only what the server could not.
 *
 * Every read of a question shares one budget, not the request's signal. A read past the
 * budget fails as a read: the render goes out `no-store` and the page reads
 * it again in the browser. The records are the exception — a wide list is
 * often slower than the budget, so a render without them may still be kept,
 * and every browser reads them under the painted page.
 *
 * A category names the page and only the API knows its name: with one in the
 * address, everything else (the cutoff and the answer) has the shorter limit
 * of a read the page can do without, and the name has the whole budget.
 */

// Short: a slow read is better read in the browser, under the painted page, than held against the whole document.
export const SSR_BUDGET_MS = 3_500
const KEEP_REFERENCE_MS = 6 * 60 * 60 * 1000

export interface ProcurementAnalyticsServerRead {
  /** The disclosure publication a server render was read under (D6); null: unknown, kept nowhere. Absent: not a server render. */
  readonly disclosure?: string | null
  /** When the server read it (epoch ms): the open tab's fail-closed clock starts from it. */
  readonly disclosureReadAt?: number
  /** Each read the server made, by the key the page's query has. */
  readonly seed: AnalyticsSeed
  /** Every read the question needs, the records aside, was read: the render may be kept by a shared cache. */
  readonly complete: boolean
  /** A read of the question the server did not get (out of time, a busy API, the bound on contract rankings): the browser asks for what is missing in turn (`in-turn.ts`), never at once. */
  readonly late?: boolean
  /** The year the cutoff's key was read under, so the browser plans the same keys around a new year. */
  readonly latest?: number
  /**
   * A category landing's name in both languages, for the route's title (`analytics-head.ts`): the API's, for a level under a
   * division. `null`: the API names no such category. Absent: not asked, or the read failed.
   */
  readonly landingName?: { readonly ro: string | null; readonly en: string | null } | null
}

/**
 * Contract-grain supplier rankings (contracts, frameworks) are bounded: the server asks for at most a pod's bound of them
 * at once (PROC-005). Past the bound the server does not ask, the render goes out incomplete (`no-store`) and the browser
 * reads the ranking, as when the budget runs out. Any scope counts. Not a cache: no question is kept (D6, below).
 */
const contractSupplierRankings = createInFlightCap('contract supplier ranking', perPodInFlight(env.VITE_APP_ENVIRONMENT))

/** Whether a plan's ranking is a contract-grain supplier ranking (PROC-005). */
export function isContractSupplierRanking(tip: PopulationId, dimension: string | null): boolean {
  return dimension === 'supplier' && POPULATIONS[tip].cutoff !== 'direct'
}

// No question is kept in the server process: every one carries direct purchases' figures, its own or its tabs' counts
// (D6, root 19 November 2026; design §24.4). The reference lists are kept, and `readNames` keeps the supplier names it read.
const reference = createServerMemo<unknown>(KEEP_REFERENCE_MS, { maxEntries: 4 })

export async function readProcurementAnalyticsForSsr(search: Readonly<Record<string, unknown>>): Promise<ProcurementAnalyticsServerRead> {
  const strings = analyticsSearchOf(search)
  const query = repaired(queryOf(strings))
  // The records' order the address holds, on their first page: a server render is anonymous, and a later page needs a
  // signed-in reader (owner, 1 December 2026). The address keeps its page; the browser reads it once it knows the reader.
  // Without a sign-in configured the page reads the address's page, and so does this render (`canReadLaterPagesNow`).
  const addressed = recordsViewOf(strings, query)
  const view = canReadLaterPagesNow() ? addressed : { ...addressed, page: 1 }
  const latest = homeYear()
  const category = query.filters.cpv?.values[0] ?? null
  const within = (ms: number) => withDeadline(undefined, ms) ?? new AbortController().signal
  const answerBudget = () => within(category ? SIDE_READ_DEADLINE_MS : SSR_BUDGET_MS)
  // The shared cutoff read keeps itself (`procurement-cutoff.ts`): its build keys the question. Within the render's budget.
  const cutoffBudget = answerBudget()
  // When the publication was read, with the cutoff: an open tab's fail-closed clock starts from it (§24.4).
  const disclosureReadAt = Date.now()
  const pinned = await untilAborted(readAnalyticsCutoff(latest), cutoffBudget).catch(() => null)
  // D6: a render whose disclosure publication cannot be read is kept nowhere — not in the memo, not by the CDN (incomplete).
  const disclosureUnknown = pinned !== null && (pinned.disclosure ?? null) === null
  const keep = (_key: string, render: () => Promise<ProcurementAnalyticsServerRead>) =>
    render().then((read) => (disclosureUnknown ? { ...read, complete: false } : read))
  // The publication the seeds were read under, read with the cutoff before them: the browser drops seeds of another (D6).
  const read = await keep(hashKey([urlSearchOf(query), query.dupa.axis === 'inregistrari' ? recordsViewSearch(view, query) : null, pinned?.build ?? null, pinned?.disclosure ?? null]), async () => {
    const budget = answerBudget()
    const namesBudget = within(SSR_BUDGET_MS)
    const seeded = async <T>(read: PlannedRead<T>, signal = budget) => ({ key: read.key, data: await read.read(signal) })
    const cutoffKey = procurementAnalyticsKeys.cutoff(latest)
    const [cutoff, counties, divisions] = await Promise.allSettled([
      pinned ? Promise.resolve<AnalyticsCutoff>(pinned) : Promise.reject(new Error('cutoff not read within the render budget')),
      untilAborted(reference('counties', () => fetchProcurementGeographyOptions()), budget),
      reference('cpv-divisions', () => readCpvDivisions(budget)),
    ])
    const seed: { key: readonly unknown[]; data: unknown }[] = []
    // The names of what the answer holds: the filters' own, and the ranked keys once the ranking is in. The category's
    // name, whatever address asked: the memo keeps one read per question, and the landing's own address shares it with
    // addresses that are not landings (`?cpv=X&dupa=<its default>`).
    const readNames = async (ranking?: Ranking, seen?: string | null): Promise<{ readonly read: boolean; readonly landingName?: ProcurementAnalyticsServerRead['landingName'] }> => {
      const names = planNames(nameKeys(query, [ranking], pinned?.disclosure ?? null), seen)
      if (!names.enabled) return { read: true }
      const [read] = await Promise.allSettled([seeded(names, namesBudget)])
      if (read.status !== 'fulfilled') return { read: false }
      seed.push(read.value)
      return { read: true, ...(category ? { landingName: (read.value.data as Names).cpv.get(cpvKey(category)) ?? null } : {}) }
    }
    if (counties.status === 'fulfilled') seed.push({ key: procurementAnalyticsKeys.counties(), data: counties.value })
    if (divisions.status === 'fulfilled') seed.push({ key: procurementAnalyticsKeys.cpvDivisions(), data: divisions.value })
    // Without the cutoff no read knows its months or its build: the page reads them all in the browser, under its category's name.
    if (cutoff.status !== 'fulfilled') {
      const { landingName } = category ? await readNames() : {}
      return { seed, complete: false, late: true, latest, ...(landingName === undefined ? {} : { landingName }) }
    }
    seed.push({ key: cutoffKey, data: cutoff.value })
    const plan = planAnswer(query, cutoff.value, { topN: 25, years: true })
    const answer: PlannedRead<unknown>[] = [plan.figures, plan.concentration, plan.ranking, plan.series, plan.years].filter((read) => read.enabled)
    const records = query.dupa.axis === 'inregistrari' ? planRecords(query, cutoff.value, view.sort, view.page) : null
    // The other populations' figures, for the counts on their tabs (and their answer, should a tab be clicked): a failure there is the browser's to read.
    // Each the question a click on its tab lands on, as the browser counts it (PROC-003).
    const others = POPULATION_ORDER.filter((tip) => tip !== query.tip)
      .map((tip) => populationQuestion(strings, tip))
      .filter(({ drops }) => !drops)
      .map((other) => planAnswer(other.query, cutoff.value, { topN: 25, years: false }))
      .filter((other) => other.figures.enabled)
    // Preserve each tab's parameters and hydration key. Never batch a direct purchase or a dropped selection.
    const awards = others.find((other) => other.scopes.now?.recordKind === 'contract_award')
    const frameworks = others.find((other) => other.scopes.now?.recordKind === 'framework_agreement')
    const tabs = query.tip === 'directe' && awards?.scopes.now && frameworks?.scopes.now && !awards.scopes.before && !frameworks.scopes.before
      ? readContractTabFigures(awards.scopes.now, frameworks.scopes.now, cutoff.value.builds.contract, budget)
      : null
    const counting = Promise.allSettled(others.map(async (other) => {
      if (!tabs || (other !== awards && other !== frameworks)) return seeded(other.figures)
      const tab = other === awards ? 'awards' : 'frameworks'
      try {
        return { key: other.figures.key, data: (await tabs)(tab) }
      } catch (error) {
        if (!budget.aborted && canRecoverContractTab(error, tab)) return seeded(other.figures)
        throw error
      }
    }))
    // When the reader asks for the entire annual history, detail and overview have the
    // same scopes, measures and build. Share only this render's pending read.
    const annual = query.dupa.axis === 'timp' && query.dupa.bucket === 'year' && plan.series.enabled && plan.years.enabled &&
      hashKey([plan.scopes.now]) === hashKey([plan.scopes.years]) ? seeded(plan.series) : null
    const readAnswer = (read: PlannedRead<unknown>) => {
      if (annual && (read === plan.series || read === plan.years)) return annual.then(({ data }) => ({ key: read.key, data }))
      return read === plan.ranking && isContractSupplierRanking(query.tip, plan.dimension) ? contractSupplierRankings(() => seeded(read)) : seeded(read)
    }
    // D6: the newest key when the ranking arrived: its keys go to the names lookup, which sends none once a newer one is seen.
    let rankingSeen: string | null | undefined
    const [settled, listed] = await Promise.all([
      Promise.allSettled(
        answer.map((read) =>
          readAnswer(read).then((value) => {
            if (read === plan.ranking) rankingSeen = newestKey()
            return value
          }),
        ),
      ),
      records?.enabled ? Promise.allSettled([seeded(records)]) : Promise.resolve([]),
    ])
    let complete = counties.status === 'fulfilled' && divisions.status === 'fulfilled'
    for (const read of settled) {
      if (read.status === 'fulfilled') seed.push(read.value)
      else complete = false
    }
    for (const read of listed) if (read.status === 'fulfilled') seed.push(read.value)
    const rankingIndex = answer.indexOf(plan.ranking)
    const rankingRead = rankingIndex >= 0 ? settled[rankingIndex] : undefined
    const ranking = rankingRead?.status === 'fulfilled' ? (rankingRead.value.data as Ranking) : undefined
    const { read: named, landingName } = await readNames(ranking, rankingSeen)
    if (!named) complete = false
    // The counts: a failed one is the browser's to read, and the render is not kept without it.
    const counted = await counting
    for (const read of counted) {
      if (read.status === 'fulfilled') seed.push(read.value)
      else complete = false
    }
    // A read refused for its build: a publication since the cutoff was read. The next render reads a fresh one.
    const failed = [...settled, ...listed, ...counted].filter((read) => read.status === 'rejected')
    const refused = failed.some((read) => isStaleBuild(read.reason))
    if (refused) forgetProcurementCutoff(latest)
    const late = failed.some((read) => !isStaleBuild(read.reason))
    return { seed, complete: complete && !refused, ...(late ? { late } : {}), latest, ...(landingName === undefined ? {} : { landingName }) }
  })
  return { ...read, disclosure: pinned?.disclosure ?? null, disclosureReadAt }
}
