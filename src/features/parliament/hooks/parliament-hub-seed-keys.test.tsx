import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider, hashKey } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

/**
 * The main page's seed defines two reads whose hooks live in modules that import the seed's own (`use-bills-list.ts`,
 * `use-agenda-list.ts`), so it cannot import them: these tests hold the keys equal, so what the server seeds is what
 * the page finds.
 */

const fetchAgendaPoints = vi.hoisted(() => vi.fn())
vi.mock('../api/parliament-agenda-points-api', async () => ({
  ...(await vi.importActual<typeof import('../api/parliament-agenda-points-api')>('../api/parliament-agenda-points-api')),
  fetchAgendaPoints,
}))

import { readBillsQuestion } from '../lib/bills-list-question'
import { hubBillStatusCountsQuery, parliamentAgendaPointsQuery } from './parliament-hub-queries'
import { useAgendaPoints } from './use-agenda-list'
import { parliamentBillStatusCountsQuery } from './use-bills-list'

const WINDOW_START = '2025-12-10'

describe('the main page’s seeded reads, under their hooks’ keys', () => {
  it('counts the bills under the bills list’s key for the same window', () => {
    expect(hashKey(hubBillStatusCountsQuery(WINDOW_START).queryKey)).toBe(hashKey(parliamentBillStatusCountsQuery({ from: WINDOW_START }).queryKey))
  })

  it('seeds the agenda’s points where the agenda block reads them, so the browser does not ask again', () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const points = { agendaKey: 'cdep:2026:1', itemCount: 3, points: [], debateCount: 2, urgentCount: 0, reservedCount: 0 }
    client.setQueryData(parliamentAgendaPointsQuery('cdep:2026:1').queryKey, points)
    const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

    const { result } = renderHook(() => useAgendaPoints('cdep:2026:1'), { wrapper })

    expect(result.current.data).toEqual(points)
    expect(fetchAgendaPoints).not.toHaveBeenCalled()
  })

  it('links the bills figure to the list’s "in progress" stage', () => {
    // The figure writes `billLocation=camera`; the list reads it as its "în lucru" stage.
    expect(readBillsQuestion({ billLocation: 'camera', from: WINDOW_START }).stage).toBe('lucru')
    expect(readBillsQuestion({ billLocation: 'camera', from: WINDOW_START }).from).toBe(WINDOW_START)
  })
})
