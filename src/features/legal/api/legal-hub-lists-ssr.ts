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
 * The server links only an act whose page is in search (`fetchIndexedActs`, one request per list). A code that is not,
 * or whose signal could not be read, is named without its link; the changes, which name whatever act changed last, are
 * then left to the browser whole.
 *
 * Each list is kept in the server process (`createKeptSideRead`): an older one is served while the next is read behind
 * it, for as long as the limits below say, so that no reader waits for a list another reader has seen. It carries the
 * time it was read, and the browser reads an old one again. Where nothing is kept (the first render after a start, or
 * after hours without a reader) the render waits for the lists up to `FIRST_WAIT_MS`: without them its HTML has no link
 * to an act. A list the server does not have by then is the browser's, as every list was before.
 */

/** One of the page's reads, filled. */
export type HubListSeed = { readonly queryKey: readonly unknown[]; readonly data: unknown; readonly readAt: number }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
/**
 * Measured, re-validate: on 29 December 2026 all the lists were here after 689 to 820 ms (five times with nothing kept,
 * the development API), and once, just after that API had been away, after 1.9 s. The same render waits up to 5 s for
 * the page's figures.
 */
const FIRST_WAIT_MS = 2_500
/** Read again after the time the band takes an answer for fresh; served no longer than `maxAgeMs`. */
const CODES_KEPT = { keepMs: 10 * MINUTE, maxAgeMs: 24 * HOUR, waitMs: FIRST_WAIT_MS }
const CHANGES_KEPT = { keepMs: 5 * MINUTE, maxAgeMs: 6 * HOUR, waitMs: FIRST_WAIT_MS }

const CODE_ACTS = HUB_CODES.map((code) => code.actId)

type CodesRead = {
  readonly readAt: number
  readonly texts: ReadonlyMap<string, ServedText | null>
  readonly forms: readonly HubCodeForm[]
  /** Null when only this read failed: the rows and their links stand without it. */
  readonly dates: ReadonlyMap<string, string | null> | null
}

const readCodes = createKeptSideRead<CodesRead>(CODES_KEPT)
/** The codes whose pages are in search, read and kept apart from their texts. */
const readLinkedCodes = createKeptSideRead<ReadonlySet<string>>(CODES_KEPT)

async function fetchCodes(signal: AbortSignal | undefined): Promise<CodesRead> {
  const readAt = Date.now()
  const texts = await fetchHubCodesTexts(signal)
  const forms = olderForms(texts)
  const dates = forms.length > 0 ? await fetchHubCodesFormDates(forms, signal).catch(() => null) : null
  return { readAt, texts, forms, dates }
}

type ChangesRead = {
  readonly readAt: number
  /** The Bucharest day the list goes up to. */
  readonly today: string
  /** Null when an act the rows name is not in search. */
  readonly page: LegalChangesPage | null
}
type CountRead = {
  readonly readAt: number
  /** The Bucharest day its thirty days end with. */
  readonly today: string
  /** Null when the API gives none. */
  readonly count: number | null
}

const readChanges = createKeptSideRead<ChangesRead>(CHANGES_KEPT)
/** The count of the last thirty days, read and kept apart from the rows: they and their links stand without it. */
const readCount = createKeptSideRead<CountRead>(CHANGES_KEPT)

async function fetchChanges(today: string, signal: AbortSignal | undefined): Promise<ChangesRead> {
  const readAt = Date.now()
  const page = await fetchRecentChangesPage({ kinds: CHANGE_KINDS, until: changesWindow(today).until }, { first: CHANGES_SHOWN, signal })
  const named = [...new Set(page.items.flatMap((row) => (row.sourceAct ? [row.actId, row.sourceAct.actId] : [row.actId])))]
  const indexed = await fetchIndexedActs(named, signal)
  if (!named.every((actId) => indexed.has(actId))) return { readAt, today, page: null }
  // The band shows no summary: none goes out with the page.
  const items = page.items.map((row) => (row.sourceAct ? { ...row, sourceAct: { ...row.sourceAct, description: null } } : row))
  return { readAt, today, page: { ...page, items } }
}

async function fetchCount(today: string, signal: AbortSignal | undefined): Promise<CountRead> {
  const readAt = Date.now()
  const { since, until } = changesWindow(today)
  return { readAt, today, count: await fetchRecentChangesCount({ kinds: CHANGE_KINDS, since, until }, { signal }) }
}

/** The bands' reads the server could fill; `today` is the Bucharest day, as the changes band takes it. */
export async function readHubListsForSsr(today: string): Promise<readonly HubListSeed[]> {
  // Started with the rows; waited for, up to the same limit, only where there are rows of today to set it above.
  const counting = readCount('changes', (signal) => fetchCount(today, signal), { isCurrent: (kept) => kept.today === today })
  const [codes, linked, changes] = await Promise.all([
    readCodes('codes', fetchCodes),
    readLinkedCodes('codes', (signal) => fetchIndexedActs(CODE_ACTS, signal)),
    readChanges('changes', (signal) => fetchChanges(today, signal), { isCurrent: (kept) => kept.today === today }),
  ])
  const seeds: HubListSeed[] = []
  if (codes) {
    const { readAt, texts, forms, dates } = codes
    seeds.push({ queryKey: hubCodesKey, data: texts, readAt }, { queryKey: hubCodesHeldKey, data: CODE_ACTS.filter((actId) => !linked?.has(actId)), readAt })
    if (dates) seeds.push({ queryKey: hubCodesDatesKey(forms), data: dates, readAt })
  }
  if (changes?.page) {
    const { since, until } = changesWindow(today)
    // After midnight the rows of the day before stand, each with its own date, until the new day's are read; the
    // browser takes them for old whatever their age. The count is of the last thirty days, so it does not stand.
    const isToday = changes.today === today
    seeds.push({ queryKey: hubChangesKey(until), data: changes.page, readAt: isToday ? changes.readAt : 0 })
    // Nor does one read much earlier or later than the rows, as after a failed read of either: it could count changes
    // the rows do not show.
    const counted = isToday ? await counting : undefined
    if (counted?.today === today && Math.abs(changes.readAt - counted.readAt) <= CHANGES_KEPT.keepMs) {
      seeds.push({ queryKey: hubChangesCountKey(since, until), data: counted.count, readAt: counted.readAt })
    }
  }
  return seeds
}
