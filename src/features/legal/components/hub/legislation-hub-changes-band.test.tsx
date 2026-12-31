import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor } from '@/test/test-utils'
import { bucharestToday } from '../../lib/legal-coverage'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { readonly children: ReactNode; readonly to?: string }) => <a href={to}>{children}</a>,
}))
vi.mock('../../api/legal-changes-api', () => ({ fetchRecentChangesPage: vi.fn(), fetchRecentChangesCount: vi.fn() }))

import { fetchRecentChangesCount, fetchRecentChangesPage } from '../../api/legal-changes-api'
import { CHANGE_KINDS } from '../../lib/legal-changes-blocks'
import { ChangesBand } from './legislation-hub-bands'

const pageMock = vi.mocked(fetchRecentChangesPage)
const countMock = vi.mocked(fetchRecentChangesCount)

beforeEach(() => {
  pageMock.mockReset()
  countMock.mockReset()
  pageMock.mockResolvedValue({ items: [], endCursor: null })
  countMock.mockResolvedValue(12)
})

/** The hub's band follows the Modificări page (owner, 28 November 2026: "Same rule now"). */
describe('the hub changes band', () => {
  it('asks for changes to existing acts only, its count too', async () => {
    render(<ChangesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/12/)
    expect(pageMock).toHaveBeenCalledWith(expect.objectContaining({ kinds: CHANGE_KINDS }), expect.anything())
    expect(countMock).toHaveBeenCalledWith(expect.objectContaining({ kinds: CHANGE_KINDS }), expect.anything())
  })

  it('keys its reads on the kinds, so an all-kinds read of the same day is never reused', async () => {
    const queryClient = createTestQueryClient()
    render(<ChangesBand />, { queryClient })
    await screen.findByText(/12/)
    const keys = queryClient.getQueryCache().findAll().map((query) => query.queryKey)
    expect(keys.length).toBe(2)
    expect(keys.every((key) => key.includes(CHANGE_KINDS))).toBe(true)
  })

  it('ends its window on the Bucharest day, not the browser’s', async () => {
    // A reader in New York at 20:30 on 28 November: it is already 29 November in Bucharest.
    const zone = process.env.TZ
    process.env.TZ = 'America/New_York'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-29T01:30:00Z'))
    try {
      render(<ChangesBand />, { queryClient: createTestQueryClient() })
      await screen.findByText(/12/)
      expect(bucharestToday()).toBe('2026-11-29')
      expect(pageMock).toHaveBeenCalledWith(expect.objectContaining({ until: '2026-11-29' }), expect.anything())
    } finally {
      vi.useRealTimers()
      if (zone === undefined) delete process.env.TZ
      else process.env.TZ = zone
    }
  })

  describe('its sentence and its rows', () => {
    const TODAY = '2026-12-24'
    const row = (effectiveDate: string | null, index: number) => ({
      eventId: `e${index}`,
      eventKind: 'modificare' as const,
      effectiveDate,
      eventSource: 'portal' as const,
      sourceAct: null,
      actId: `12131${index}`,
      displayCitation: `OUG nr. ${index + 1}/2019`,
      status: null,
    })
    const show = async (dates: readonly (string | null)[], count: number) => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00Z`) })
      pageMock.mockResolvedValue({ items: dates.map(row), endCursor: null })
      countMock.mockResolvedValue(count)
      const queryClient = createTestQueryClient()
      const { container } = render(<ChangesBand />, { queryClient })
      await screen.findByText('OUG nr. 1/2019')
      await waitFor(() => expect(queryClient.isFetching()).toBe(0))
      return container.textContent ?? ''
    }
    afterEach(() => {
      vi.useRealTimers()
    })

    // The window of 24 December 2026 starts on 25 November.
    it.each([
      ['two changes in the window above an older one', ['2026-12-01', '2026-11-25', '2026-11-24'], 2, /În ultimele 30 de zile\D*\b2\b/u],
      ['more changes in the window than rows', ['2026-12-01', '2026-11-25'], 12, /În ultimele 30 de zile\D*\b12\b/u],
      ['no change since the day before the window, none counted', ['2026-11-24'], 0, /nu e înregistrată niciuna/],
      ['a row without a date', [null], 3, /În ultimele 30 de zile\D*\b3\b/u],
    ])('are said together when they agree: %s', async (_case, dates, count, sentence) => {
      expect(await show(dates, count)).toMatch(sentence)
    })

    // Two reads: one of them can be the older for a few minutes (a failed read, midnight, acts added in between).
    it.each([
      ['changes counted above rows older than the window', ['2026-11-24'], 3],
      ['none counted above a row of the window', ['2026-11-25'], 0],
      ['fewer counted than the rows of the window', ['2026-12-01', '2026-11-25'], 1],
      ['more counted than the rows of the window, an older row below them', ['2026-12-01', '2026-11-24'], 2],
    ])('do not contradict each other: %s', async (_case, dates, count) => {
      const text = await show(dates, count)
      expect(text).toContain('Cea mai recentă modificare înregistrată a intrat în vigoare pe')
      expect(text).not.toContain('ultimele 30 de zile')
    })
  })
})
