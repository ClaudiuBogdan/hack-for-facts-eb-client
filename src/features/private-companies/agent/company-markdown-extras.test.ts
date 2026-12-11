import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The payers, read for a markdown request alone (owner's Q1; root's D6 conditions; procurement-da-api's budget): one
 * read in flight per pod, refused past it; a deadline, after which the markdown says it could not read them but the
 * slot stays held until the read settles; no retry; a withheld code (PROC-DG0B) passed through as withheld.
 */

const fetchCompanyProcurement = vi.hoisted(() => vi.fn())
vi.mock('@/features/procurement/api/procurement-company-read', () => ({ fetchCompanyProcurement }))
// The public money, read here for the markdown alone (the page's server render no longer reads it): none by default.
const fetchCompanyPublicMoney = vi.hoisted(() => vi.fn())
vi.mock('../api/private-company-api', () => ({ fetchCompanyPublicMoney }))

const { loadCompanyMarkdownExtras } = await import('./company-markdown-extras')

const OPEN = { cui: '22202108', profile: {} as never, seo: { open: true } as never }
const SLICE = {
  direct: {
    status: 'ready',
    value: {
      analytics: {
        stats: { recordCount: '2', withValueCount: '2', minMonth: '2025-01', maxMonth: '2025-06', meta: { answerability: 'served' } },
        meta: { authoritiesRankedBy: 'value' },
        topAuthorities: [],
        topCategories: [],
      },
      newest: [],
    },
  },
  contracts: { status: 'ready', value: { kind: 'none' } },
}

beforeEach(() => {
  fetchCompanyProcurement.mockReset()
  fetchCompanyPublicMoney.mockReset()
  fetchCompanyPublicMoney.mockResolvedValue(null)
})

describe('loadCompanyMarkdownExtras', () => {
  it('reads nothing for a page with no markdown', async () => {
    expect(await loadCompanyMarkdownExtras({ loaderData: { cui: '22202108' } })).toBeUndefined()
    expect(fetchCompanyProcurement).not.toHaveBeenCalled()
    expect(fetchCompanyPublicMoney).not.toHaveBeenCalled()
  })

  it('reads the public money beside the payers: its answer, none as an answer, and past its deadline or failed, unread', async () => {
    fetchCompanyProcurement.mockResolvedValue(SLICE)
    const money = { totalRon: 10, flowCount: 1, byFlowType: [{ flowType: 'procurement_contract', totalRon: 10, count: 1 }], byYear: [] }
    fetchCompanyPublicMoney.mockResolvedValueOnce(money)
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN }))?.money).toEqual({ status: 'ready', data: money })
    expect(fetchCompanyPublicMoney).toHaveBeenLastCalledWith('22202108', expect.any(AbortSignal))

    fetchCompanyPublicMoney.mockResolvedValueOnce(null)
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN }))?.money).toEqual({ status: 'ready', data: null })

    fetchCompanyPublicMoney.mockRejectedValueOnce(new Error('down'))
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN }))?.money).toEqual({ status: 'failed' })

    // Past its deadline: unread, and the request is cancelled.
    let signal: AbortSignal | undefined
    fetchCompanyPublicMoney.mockImplementationOnce((_cui: string, given: AbortSignal) => {
      signal = given
      return new Promise(() => undefined)
    })
    const late = await loadCompanyMarkdownExtras({ loaderData: OPEN, moneyDeadlineMs: 5 })
    expect(late?.money).toEqual({ status: 'failed' })
    expect(late?.payers).toMatchObject({ status: 'ok' })
    expect(signal?.aborted).toBe(true)
  })

  it('passes a withheld direct part through as withheld', async () => {
    fetchCompanyProcurement.mockResolvedValue({ ...SLICE, direct: { status: 'ready', value: { ...SLICE.direct.value, withheld: true } } })
    const extras = await loadCompanyMarkdownExtras({ loaderData: OPEN })
    expect(extras?.payers).toMatchObject({ status: 'ok', directWithheld: true })
  })

  it('says unreadable past its deadline, and keeps the slot until the read settles', async () => {
    let settle!: (value: unknown) => void
    fetchCompanyProcurement.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)))
    const first = await loadCompanyMarkdownExtras({ loaderData: OPEN, deadlineMs: 5 })
    expect(first?.payers).toEqual({ status: 'unreadable' })

    // The first read still holds the pod's one slot: a second request is refused at once, never queued.
    fetchCompanyProcurement.mockResolvedValue(SLICE)
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN }))?.payers).toEqual({ status: 'unreadable' })
    expect(fetchCompanyProcurement).toHaveBeenCalledTimes(1)

    settle(SLICE)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN }))?.payers).toMatchObject({ status: 'ok', directWithheld: false })
  })

  it('never retries a failed read: its failed parts are passed on, read once', async () => {
    // `fetchCompanyProcurement` answers a failed part as `failed`, never by rejecting (its `part()`).
    fetchCompanyProcurement.mockResolvedValue({ direct: { status: 'failed' }, contracts: { status: 'failed' } })
    const extras = await loadCompanyMarkdownExtras({ loaderData: OPEN })
    expect(extras?.payers).toMatchObject({ status: 'ok', directWithheld: false, read: { directAcquisitions: { status: 'failed' }, contracts: { status: 'failed' } } })
    expect(fetchCompanyProcurement).toHaveBeenCalledTimes(1)
  })

  // Last: a read that never settles holds the module's one slot until the hold passes.
  it('frees the slot once the hold passes, even when a part ignores the abort and never settles', async () => {
    fetchCompanyProcurement.mockReturnValueOnce(new Promise(() => {}))
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN, deadlineMs: 5, holdMs: 20 }))?.payers).toEqual({ status: 'unreadable' })
    await new Promise((resolve) => setTimeout(resolve, 40))
    fetchCompanyProcurement.mockResolvedValue(SLICE)
    expect((await loadCompanyMarkdownExtras({ loaderData: OPEN }))?.payers).toMatchObject({ status: 'ok' })
  })
})
