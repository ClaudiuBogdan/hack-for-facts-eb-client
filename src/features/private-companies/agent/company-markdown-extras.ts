import { createInFlightCap } from '@/lib/ssr/in-flight-cap'
import { toCompanyProcurementRead } from '../lib/company-procurement-read'
import type { CompanyMoneyRead } from '../lib/company-profile-model'
import { hasCompanyMarkdown, type CompanyMarkdownExtras, type CompanyMarkdownLoaderData } from './company-markdown'

/**
 * Who buys from the company, read on the server for a markdown request only (owner's Q1, 30 Nov 2026), never for a
 * browser's HTML. The page reads the same thing in the browser (`fetchCompanyProcurement`). Root's D6 conditions and
 * procurement-da-api's budget (30 Nov 2026):
 * - the API's answer as it is: a withheld code (PROC-DG0B) stays withheld, and nothing fills a gap from elsewhere;
 * - one read in flight per pod, its own (not the award probe's): past it a read is not started;
 * - a deadline (4 s, until procurement-da-api's measurement sets it): past it the markdown says it could not read the
 *   payers, but the slot stays held until the read settles or `HOLD_MS` passes, since the database keeps working
 *   after the client gives up — a burst can never stack more than the cap there;
 * - no retry; the answer is `private, no-store` like every markdown answer.
 */
export const COMPANY_PAYERS_DEADLINE_MS = 4_000
const HOLD_MS = 15_000
const payerSlots = createInFlightCap('company markdown payers', 1)

/**
 * The public money, read here for the markdown alone since the page's server render no longer reads it (owner,
 * 11 December 2026): beside the payers, under the same deadline, cancelled past it, never retried. Past it or failed,
 * the markdown says it could not be read.
 */
export const COMPANY_MONEY_DEADLINE_MS = COMPANY_PAYERS_DEADLINE_MS

export async function loadCompanyMarkdownExtras({
  loaderData,
  deadlineMs = COMPANY_PAYERS_DEADLINE_MS,
  moneyDeadlineMs = COMPANY_MONEY_DEADLINE_MS,
  holdMs = HOLD_MS,
}: {
  readonly loaderData: CompanyMarkdownLoaderData
  readonly deadlineMs?: number
  readonly moneyDeadlineMs?: number
  readonly holdMs?: number
}): Promise<CompanyMarkdownExtras | undefined> {
  if (!hasCompanyMarkdown(loaderData)) return undefined
  const [{ fetchCompanyProcurement }, { fetchCompanyPublicMoney }] = await Promise.all([
    import('@/features/procurement/api/procurement-company-read'),
    import('../api/private-company-api'),
  ])
  const controller = new AbortController()
  const moneyController = new AbortController()
  // The slot is held by the read itself, not by the deadline: it frees when the read settles, or at the hold, when the
  // read is cancelled and the slot freed whether or not it settles (a part that ignores the signal cannot keep it).
  const read = payerSlots(() => settledOrHeld(fetchCompanyProcurement(loaderData.cui, controller.signal), holdMs, controller))
  // Wrapped, so a company with no public money (null) is an answer, and only a failure or the deadline is none.
  const moneyRead = fetchCompanyPublicMoney(loaderData.cui, moneyController.signal).then((data) => ({ data }))
  const [slice, answered] = await Promise.all([within(read, deadlineMs), within(moneyRead, moneyDeadlineMs)])
  if (!answered) moneyController.abort()
  const money: CompanyMoneyRead = answered ? { status: 'ready', data: answered.data } : { status: 'failed' }
  if (!slice) return { payers: { status: 'unreadable' }, money }
  const payers = toCompanyProcurementRead(slice)
  return { payers: { status: 'ok', read: payers, directWithheld: payers.directWithheld }, money }
}

/** The read's own outcome, or, once `ms` pass first, its cancellation and a rejection that frees the slot holding it. */
function settledOrHeld<T>(promise: Promise<T>, ms: number, controller: AbortController): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort()
      reject(new Error(`company payers held past ${ms} ms`))
    }, ms)
    if (typeof timer === 'object' && 'unref' in timer) timer.unref()
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error instanceof Error ? error : new Error(String(error)))
      },
    )
  })
}

/** The read's answer, or null once `ms` have passed or it failed (busy, refused, down): never retried. */
function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms)
    if (typeof timer === 'object' && 'unref' in timer) timer.unref()
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        clearTimeout(timer)
        resolve(null)
      },
    )
  })
}
