import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'

import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { render, screen } from '@/test/test-utils'
import type { PublicInstitutionsState } from '../hooks/use-public-institutions-page'
import { LINK, PublicInstitutionsHead } from './public-institutions-head'

const page = {
  chips: [],
  coverage: null,
  filter: {},
  income: false,
  locale: 'ro',
  periodLabel: '2026',
  reports: 'principal',
  selection: { measure: 'total', year: 2026 },
  sentence: 'Cheltuielile instituțiilor publice, în 2026',
  setFilter: vi.fn(),
  subject: 'Cheltuielile instituțiilor publice',
  topic: null,
} as unknown as PublicInstitutionsState

/** The head at an address of its page, over the app's search codec, with a root that keeps every key, as the app's root does. */
async function linkAt(address: string) {
  const rootRoute = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const route = createRoute({ getParentRoute: () => rootRoute, path: '/public-institutions', component: () => <PublicInstitutionsHead page={page} onFilters={vi.fn()} /> })
  const router = createRouter({
    routeTree: rootRoute.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [address] }),
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
  })
  render(<RouterProvider router={router as never} />)
  return screen.findByRole('link', { name: 'Creează un grup' })
}

describe('the link to create a group', () => {
  it('opens the empty editor, with none of the ranking’s own keys', async () => {
    expect(await linkAt('/public-institutions?sortBy=amount&page=2')).toHaveAttribute('href', '/entities/group')
  })

  it('keeps the language of the address', async () => {
    expect(await linkAt('/public-institutions?lang=en&sortBy=amount')).toHaveAttribute('href', '/entities/group?lang=en')
  })

  it('stands after „Întrebări”, as one more quiet control of the row', async () => {
    const link = await linkAt('/public-institutions')
    expect(link).toHaveClass(...LINK.split(' '))
    expect(link.previousElementSibling).toBe(screen.getByRole('button', { name: 'Întrebări' }))
    expect(link.nextElementSibling).toBe(screen.getByRole('button', { name: 'Copiază linkul' }))
  })
})
