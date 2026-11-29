import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { contest } from '../test/catalog-fixtures'

const { fetchPlaces } = vi.hoisted(() => ({ fetchPlaces: vi.fn() }))
vi.mock('../api/elections-catalog-api', () => ({ fetchElectionScopePlaces: fetchPlaces }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ search, children }: { search: { loc?: string }; children: ReactNode }) => (
    <a href={search.loc ? '?loc=' + encodeURIComponent(search.loc) : '?'}>{children}</a>
  ),
}))
const { RegionResultsPicker } = await import('./region-results-picker')

describe('contest result area selection', () => {
  it('reads only on open and links the matched historical place to its own result', async () => {
    const national = contest({
      jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null },
    })
    const historical = {
      placeKey: 'uat:95499',
      placeType: 'uat',
      sirutaCode: '95499',
      countyCode: 'IS',
      name: 'TARGU FRUMOS',
      countyName: 'IAȘI',
    }
    fetchPlaces.mockImplementation(async (_contest, _type, page, search) => ({
      items: search === 'Ion Neculce' ? [{ place: historical }] : [],
      page,
      pageSize: 20,
      total: search === 'Ion Neculce' ? 1 : 0,
      hasMore: false,
    }))
    render(<RegionResultsPicker contest={national} />, { queryClient: createTestQueryClient() })
    expect(fetchPlaces).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Alege zona' }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'uat' } })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Ion Neculce' } })
    fireEvent.click(screen.getByRole('button', { name: 'Caută' }))
    const link = await screen.findByRole('link', { name: /TARGU FRUMOS/u })
    expect(link).toHaveAttribute('href', '?loc=uat%3A95499')
    await waitFor(() => expect(fetchPlaces).toHaveBeenCalledWith(national, 'uat', 1, 'Ion Neculce', expect.any(AbortSignal)))
  })
})
