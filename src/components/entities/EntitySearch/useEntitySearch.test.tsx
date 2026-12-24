import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { useEntitySearch } from './useEntitySearch'
import { Analytics } from '@/lib/analytics'

const navigateMock = vi.fn()
const searchEntitiesMock = vi.fn()
let currentSearchState: Record<string, unknown> = {}
/** Set: what the field has asked so far, while the reader types on. Unset: the field asks at once. */
let askedTerm: string | undefined

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useSearch: () => currentSearchState,
}))

vi.mock('@/lib/api/entities', () => ({
  searchEntities: (...args: unknown[]) => searchEntitiesMock(...args),
}))

vi.mock('@/lib/analytics', () => ({
  Analytics: {
    EVENTS: {
      EntitySearchPerformed: 'entity_search_performed',
      EntitySearchSelected: 'entity_search_selected',
    },
    capture: vi.fn(),
  },
}))

vi.mock('@/lib/hooks/useDebouncedValue', () => ({
  useDebouncedValue: (value: string) => askedTerm ?? value,
}))

function createWrapper() {
  const queryClient = createTestQueryClient()

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    )
  }

  return { Wrapper, queryClient }
}

describe('useEntitySearch', () => {
  beforeEach(() => {
    navigateMock.mockReset()
    searchEntitiesMock.mockReset()
    currentSearchState = {}
    askedTerm = undefined
    searchEntitiesMock.mockResolvedValue([
      { cui: '4305857', name: 'Cluj-Napoca' },
    ])
  })

  it('reuses cached results for the same normalized search term', async () => {
    const { Wrapper } = createWrapper()
    const firstHook = renderHook(() => useEntitySearch(), { wrapper: Wrapper })

    act(() => {
      firstHook.result.current.setSearchTerm('  Cluj  ')
    })

    await waitFor(() => {
      expect(firstHook.result.current.results).toEqual([
        { cui: '4305857', name: 'Cluj-Napoca' },
      ])
    })

    expect(searchEntitiesMock).toHaveBeenCalledTimes(1)
    expect(searchEntitiesMock).toHaveBeenLastCalledWith('Cluj', 8, undefined)

    firstHook.unmount()

    const secondHook = renderHook(() => useEntitySearch(), { wrapper: Wrapper })

    act(() => {
      secondHook.result.current.setSearchTerm('Cluj')
    })

    await waitFor(() => {
      expect(secondHook.result.current.results).toEqual([
        { cui: '4305857', name: 'Cluj-Napoca' },
      ])
    })

    expect(searchEntitiesMock).toHaveBeenCalledTimes(1)
  })

  it('does not create separate cache entries for whitespace-only query changes', async () => {
    const { Wrapper, queryClient } = createWrapper()
    const { result } = renderHook(() => useEntitySearch(), { wrapper: Wrapper })

    act(() => {
      result.current.setSearchTerm('  Cluj  ')
    })

    await waitFor(() => {
      expect(result.current.results).toHaveLength(1)
    })

    act(() => {
      result.current.setSearchTerm('Cluj')
    })

    await waitFor(() => {
      expect(result.current.results).toHaveLength(1)
    })

    const entitySearchQueries = queryClient
      .getQueryCache()
      .findAll({ queryKey: ['entitySearch'] })
      .filter((query) => query.queryKey[1] === 'Cluj')

    expect(entitySearchQueries).toHaveLength(1)
    expect(entitySearchQueries[0]?.queryKey).toEqual([
      'entitySearch',
      'Cluj',
      undefined,
      undefined,
    ])
    expect(searchEntitiesMock).toHaveBeenCalledTimes(1)
  })

  it('reports a failed read as an error, without the previous term\'s results', async () => {
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useEntitySearch(), { wrapper: Wrapper })

    act(() => {
      result.current.setSearchTerm('Cluj')
    })
    await waitFor(() => {
      expect(result.current.results).toHaveLength(1)
    })

    searchEntitiesMock.mockRejectedValue(new Error('Entity search returned no result list'))
    act(() => {
      result.current.setSearchTerm('Sibiu')
    })

    // The selector shows its existing error, not "No entities found".
    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
    expect(result.current.results).toEqual([])
  })

  it('lets a search finish when the field goes away', async () => {
    let answer: (nodes: unknown) => void = () => undefined
    searchEntitiesMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const { Wrapper, queryClient } = createWrapper()
    const { result, unmount } = renderHook(() => useEntitySearch(), { wrapper: Wrapper })
    act(() => {
      result.current.setSearchTerm('Cluj')
    })
    await waitFor(() => {
      expect(searchEntitiesMock).toHaveBeenCalledTimes(1)
    })
    unmount()
    answer([{ cui: '4305857', name: 'Cluj-Napoca' }])
    await waitFor(() => {
      expect(queryClient.getQueryData(['entitySearch', 'Cluj', undefined, undefined])).toEqual([{ cui: '4305857', name: 'Cluj-Napoca' }])
    })
  })

  it('takes the first of the results on the screen by Enter, also when a newer text is not asked yet', async () => {
    const GILAU = { cui: '4485405', name: 'Comuna Gilău' }
    searchEntitiesMock.mockResolvedValue([GILAU])
    const onSelect = vi.fn()
    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useEntitySearch({ onSelect, selectionBehavior: 'callback-only' }), { wrapper: Wrapper })
    askedTerm = 'gilau'
    act(() => {
      result.current.setSearchTerm('gilau')
      result.current.openDropdown()
    })
    await waitFor(() => {
      expect(result.current.results).toEqual([GILAU])
    })
    act(() => {
      result.current.setSearchTerm('feleacu')
    })

    act(() => {
      result.current.handleKeyDown({ key: 'Enter', preventDefault: vi.fn() } as unknown as React.KeyboardEvent)
    })

    expect(onSelect).toHaveBeenCalledExactlyOnceWith(GILAU)
    expect(result.current.searchTerm).toBe('')
    expect(result.current.isDropdownOpen).toBe(false)
  })

  it('routes preferred-entity searches to primarie for non-county UATs', async () => {
    searchEntitiesMock.mockResolvedValue([
      {
        cui: '4305857',
        name: 'Cluj-Napoca',
        entity_type: 'admin_municipality',
        is_uat: true,
      },
    ])

    const { Wrapper } = createWrapper()
    const { result } = renderHook(
      () => useEntitySearch({ selectionBehavior: 'navigate-to-preferred-entity' }),
      { wrapper: Wrapper },
    )

    act(() => {
      result.current.setSearchTerm('Cluj')
    })

    await waitFor(() => {
      expect(result.current.results).toHaveLength(1)
    })

    act(() => {
      result.current.handleSelection(0)
    })

    expect(navigateMock).toHaveBeenCalledWith({
      to: '/entities/4305857',
      search: {},
    })
    // A pick sends no code (TEL-001, owner 11 December 2026).
    expect(Analytics.capture).toHaveBeenCalledWith('entity_search_selected')
    expect(JSON.stringify(vi.mocked(Analytics.capture).mock.calls)).not.toContain('4305857')
  })

  it('preserves route search state when switching entities', async () => {
    currentSearchState = {
      view: 'map',
      lang: 'en',
      currency: 'EUR',
      inflation_adjusted: true,
    }
    searchEntitiesMock.mockResolvedValue([
      {
        cui: '4305857',
        name: 'Cluj-Napoca',
        entity_type: 'admin_municipality',
        is_uat: false,
      },
    ])

    const { Wrapper } = createWrapper()
    const { result } = renderHook(() => useEntitySearch(), { wrapper: Wrapper })

    act(() => {
      result.current.setSearchTerm('Cluj')
    })

    await waitFor(() => {
      expect(result.current.results).toHaveLength(1)
    })

    act(() => {
      result.current.handleSelection(0)
    })

    expect(navigateMock).toHaveBeenCalledWith({
      to: '/entities/4305857',
      search: {
        view: 'map',
        lang: 'en',
        currency: 'EUR',
        inflation_adjusted: true,
      },
    })
  })
})
