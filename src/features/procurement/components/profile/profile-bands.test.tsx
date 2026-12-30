import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { mockAllIsIntersecting } from 'react-intersection-observer/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CategoryBand } from './profile-bands'

const fetchCategoryParties = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-category-parties-api', () => ({ fetchCategoryParties }))
vi.mock('./category-parties', () => ({ CategoryPartiesRows: ({ rows }: { readonly rows: readonly unknown[] }) => <p>{`${rows.length} categorii`}</p> }))

const YEAR = { kind: 'year', year: 2025, from: '2025-01', through: null } as const
const EARLIER = { ...YEAR, year: 2024, from: '2024-01' } as const
const ROW = { division: '45', name: { ro: null, en: '45' }, value: 1, count: 1, parties: null }

/** The band's reads are the page's heaviest: a reader who never comes near them asks for none. */
describe('CategoryBand', () => {
  beforeEach(() => {
    fetchCategoryParties.mockReset().mockResolvedValue({ rows: [ROW], other: null })
  })
  const band = (period: typeof YEAR | typeof EARLIER, client: QueryClient) => (
    <QueryClientProvider client={client}>
      <CategoryBand side="institution" cui="4364446" period={period} idPrefix="cumparator" analysis={{ search: null, hint: '', kind: 'band-what' }} />
    </QueryClientProvider>
  )

  it('asks once the reader comes near it, and again only near it for another period', async () => {
    const client = new QueryClient()
    const page = render(band(YEAR, client))
    expect(fetchCategoryParties).not.toHaveBeenCalled()
    mockAllIsIntersecting(true)
    expect(await screen.findByText('1 categorii')).toBeInTheDocument()
    expect(fetchCategoryParties).toHaveBeenCalledTimes(1)

    page.rerender(band(EARLIER, client))
    expect(fetchCategoryParties).toHaveBeenCalledTimes(1)
    mockAllIsIntersecting(true)
    expect(await screen.findByText('1 categorii')).toBeInTheDocument()
    expect(fetchCategoryParties.mock.calls.map(([, , period]) => period.year)).toEqual([2025, 2024])
  })
})
