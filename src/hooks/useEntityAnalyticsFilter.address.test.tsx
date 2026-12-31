import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => undefined }))

const { defaultEntityAnalyticsFilter, EntityAnalyticsAddressContext, useEntityAnalyticsFilter } = await import('./useEntityAnalyticsFilter')

describe('useEntityAnalyticsFilter at an address with values it cannot read', () => {
  // The browser can draw the page before the route has moved to the clean address: no error page in between.
  it('reads the page’s defaults for them instead of throwing', () => {
    const search = { view: 'zz', page: 'abc', sortOrder: 'x', filter: 'abc', treemapDepth: 'zz', treemapPath: 'fn:65', transferFilter: 'no-transfers' }
    const wrapper = ({ children }: { readonly children: ReactNode }) => (
      <EntityAnalyticsAddressContext.Provider value={{ search, change: vi.fn() }}>{children}</EntityAnalyticsAddressContext.Provider>
    )
    const { result } = renderHook(() => useEntityAnalyticsFilter(), { wrapper })
    expect(result.current).toMatchObject({ view: 'table', page: 1, sortOrder: 'desc', filter: defaultEntityAnalyticsFilter, treemapPath: 'fn:65', transferFilter: 'no-transfers' })
    expect(result.current.treemapDepth).not.toBe('zz')
  })
})
