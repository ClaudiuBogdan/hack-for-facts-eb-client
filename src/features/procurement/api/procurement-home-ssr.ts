import { withDeadline } from '@/lib/ssr/deadline-signal'
import { HOME_LARGEST_AWARDS, type HomeAwards } from '../lib/home-awards'
import type { NationalRead } from '../lib/home-model'
import {
  fetchProcurementHomeAwards,
  fetchProcurementHomeCategories,
  fetchProcurementHomeNational,
  type HomeCategoriesRead,
} from './procurement-home-api'

/**
 * The front door's server reads, for the route loader only.
 *
 * TanStack Start sends no HTML until every loader resolves, and the national
 * reads take 0.5–1 s against the API. The national figures and the categories carry direct purchases, so they are
 * read on every render: D6 (root, 19 November 2026): direct-purchase reads are never kept in the server process. The
 * API is the one enforcer, and the only windows are the CDN's ten minutes and the open-tab bound (design §24.4).
 * The year's largest contract awards are read beside them (the national contract-award list, by value: 0.2–0.4 s on
 * dev for the whole year, 1 December 2026), under a shorter deadline of their own, so they never hold the page past
 * the national reads. Past its deadline a read fails as a read: its band retries in the browser and the render goes
 * out `no-store`.
 */

const SSR_DEADLINE_MS = 5_000
/** The largest awards: their read and the winners' read after it, well inside the national reads' deadline. */
const AWARDS_DEADLINE_MS = 2_500

const deadline = (ms: number = SSR_DEADLINE_MS) => withDeadline(undefined, ms)

export interface ProcurementHomeServerRead {
  /** The year the reads describe, whatever failed: the browser seeds and reads under it. */
  readonly year: number
  readonly national?: NationalRead
  readonly categories?: HomeCategoriesRead
  readonly awards?: HomeAwards
}

/** The three reads side by side; a failed one is left out, and the others stand. */
export async function readProcurementHomeForSsr(year: number): Promise<ProcurementHomeServerRead> {
  const [nationalRead, categoriesRead, awardsRead] = await Promise.allSettled([
    fetchProcurementHomeNational(year, deadline()),
    fetchProcurementHomeCategories(year, deadline()),
    fetchProcurementHomeAwards({ from: `${year}-01`, to: `${year}-12` }, HOME_LARGEST_AWARDS, deadline(AWARDS_DEADLINE_MS)),
  ])
  return {
    year,
    ...(nationalRead.status === 'fulfilled' ? { national: nationalRead.value } : {}),
    ...(categoriesRead.status === 'fulfilled' ? { categories: categoriesRead.value } : {}),
    ...(awardsRead.status === 'fulfilled' ? { awards: awardsRead.value } : {}),
  }
}
