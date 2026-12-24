import type { LegalChangesPage } from '@/schemas/legal'
import { createKeptSideRead } from '@/lib/ssr/kept-side-read'
import { CHANGES_SHOWN, changesWindow } from '../components/hub/legislation-hub-lib'
import { CHANGE_KINDS } from '../lib/legal-changes-blocks'
import { HUB_CODES, olderForms, type HubCodeForm, type ServedText } from '../lib/legal-hub-codes'
import { hubChangesCountKey, hubChangesKey, hubCodesDatesKey, hubCodesHeldKey, hubCodesKey } from '../lib/legal-hub-lists'
import { fetchIndexedActs } from './legal-acts-indexing-api'
import { fetchRecentChangesCount, fetchRecentChangesPage } from './legal-changes-api'
import { fetchHubCodesFormDates, fetchHubCodesTexts } from './legal-hub-codes-api'

/**
 * The legislation hub's two lists of acts, for its server render: the codes and the newest changes, as the bands read
 * them in the browser, so that the HTML holds their rows as links.
 *
 * The server links only an act whose page is in search (`fetchIndexedActs`, one request per list). A code that is not is
 * named without its link; the changes, which name whatever act changed last, are then left to the browser whole.
 *
 * Each list is kept in the server process for the time its band takes an answer for fresh, and served for as long again
 * while the next one is read, as the analytics answers are (`legal-analytics-ssr.ts`): never on a signal older than
 * that. It carries the time it was read, and the browser reads an old one again. A list that could not be read, or not
 * in time, is the browser's, as every list was before.
 */

/** One of the page's reads, filled. */
export type HubListSeed = { readonly queryKey: readonly unknown[]; readonly data: unknown; readonly readAt: number }

/** How long a render waits for a list; it can do without them. */
const LIST_WAIT_MS = 1_500
const CODES_KEEP_MS = 10 * 60_000
const CHANGES_KEEP_MS = 5 * 60_000

type CodesRead = {
  readonly readAt: number
  readonly texts: ReadonlyMap<string, ServedText | null>
  readonly held: readonly string[]
  readonly forms: readonly HubCodeForm[]
  /** Null when only this read failed: the rows and their links do not wait on it. */
  readonly dates: ReadonlyMap<string, string | null> | null
}

const readCodes = createKeptSideRead<CodesRead>({ keepMs: CODES_KEEP_MS, maxAgeMs: 2 * CODES_KEEP_MS, waitMs: LIST_WAIT_MS })

async function fetchCodes(signal: AbortSignal | undefined): Promise<CodesRead> {
  const readAt = Date.now()
  const actIds = HUB_CODES.map((code) => code.actId)
  const [[texts, forms, dates], indexed] = await Promise.all([
    fetchHubCodesTexts(signal).then(async (served) => {
      const older = olderForms(served)
      return [served, older, older.length > 0 ? await fetchHubCodesFormDates(older, signal).catch(() => null) : null] as const
    }),
    fetchIndexedActs(actIds, signal),
  ])
  return { readAt, texts, forms, dates, held: actIds.filter((actId) => !indexed.has(actId)) }
}

type ChangesRead = {
  readonly readAt: number
  /** Null when an act the rows name is not in search. */
  readonly page: LegalChangesPage | null
  /** Null when the API gives none; `undefined` when this read failed: the rows do not wait on it. */
  readonly count: number | null | undefined
}

const readChanges = createKeptSideRead<ChangesRead>({ keepMs: CHANGES_KEEP_MS, maxAgeMs: 2 * CHANGES_KEEP_MS, waitMs: LIST_WAIT_MS })

async function fetchChanges(today: string, signal: AbortSignal | undefined): Promise<ChangesRead> {
  const readAt = Date.now()
  const { since, until } = changesWindow(today)
  const [page, count] = await Promise.all([
    fetchRecentChangesPage({ kinds: CHANGE_KINDS, until }, { first: CHANGES_SHOWN, signal }),
    fetchRecentChangesCount({ kinds: CHANGE_KINDS, since, until }, { signal }).catch(() => undefined),
  ])
  const named = [...new Set(page.items.flatMap((row) => (row.sourceAct ? [row.actId, row.sourceAct.actId] : [row.actId])))]
  const indexed = await fetchIndexedActs(named, signal)
  if (!named.every((actId) => indexed.has(actId))) return { readAt, page: null, count: undefined }
  // The band shows no summary: none goes out with the page.
  const items = page.items.map((row) => (row.sourceAct ? { ...row, sourceAct: { ...row.sourceAct, description: null } } : row))
  return { readAt, page: { ...page, items }, count }
}

/** The bands' reads the server could fill; `today` is the Bucharest day, as the changes band takes it. */
export async function readHubListsForSsr(today: string): Promise<readonly HubListSeed[]> {
  const [codes, changes] = await Promise.all([readCodes('codes', fetchCodes), readChanges(today, (signal) => fetchChanges(today, signal))])
  const seeds: HubListSeed[] = []
  if (codes) {
    const { readAt, texts, held, forms, dates } = codes
    seeds.push({ queryKey: hubCodesKey, data: texts, readAt }, { queryKey: hubCodesHeldKey, data: held, readAt })
    if (dates) seeds.push({ queryKey: hubCodesDatesKey(forms), data: dates, readAt })
  }
  if (changes?.page) {
    const { since, until } = changesWindow(today)
    seeds.push({ queryKey: hubChangesKey(until), data: changes.page, readAt: changes.readAt })
    if (changes.count !== undefined) seeds.push({ queryKey: hubChangesCountKey(since, until), data: changes.count, readAt: changes.readAt })
  }
  return seeds
}
