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
  useDebouncedValue: (value: string) => value,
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

  it('asks only the given source, with the query\'s signal, under a key of its own', async () => {
    const { Wrapper, queryClient } = createWrapper()
    const search = vi.fn().mockResolvedValue([{ cui: '4485391', name: 'Comuna Florești' }])
    const source = { key: 'group-institutions', search }

    const withSource = renderHook(() => useEntitySearch({ source }), { wrapper: Wrapper })
    act(() => {
      withSource.result.current.setSearchTerm(' Cluj ')
    })
    await waitFor(() => {
      expect(withSource.result.current.results).toEqual([{ cui: '4485391', name: 'Comuna Florești' }])
    })
    expect(search).toHaveBeenCalledTimes(1)
    expect(search).toHaveBeenCalledWith('Cluj', 8, expect.any(AbortSignal))
    expect(searchEntitiesMock).not.toHaveBeenCalled()

    // The same term in the shared field, while the source's answer is cached: its own read, its own answer.
    const shared = renderHook(() => useEntitySearch(), { wrapper: Wrapper })
    act(() => {
      shared.result.current.setSearchTerm('Cluj')
    })
    await waitFor(() => {
      expect(shared.result.current.results).toEqual([{ cui: '4305857', name: 'Cluj-Napoca' }])
    })
    expect(searchEntitiesMock).toHaveBeenCalledTimes(1)
    expect(searchEntitiesMock).toHaveBeenCalledWith('Cluj', 8, undefined)
    expect(search).toHaveBeenCalledTimes(1)
    expect(withSource.result.current.results).toEqual([{ cui: '4485391', name: 'Comuna Florești' }])
    expect(
      queryClient
        .getQueryCache()
        .findAll({ queryKey: ['entitySearch', 'Cluj'] })
        .map((query) => query.queryKey),
    ).toEqual([
      ['entitySearch', 'Cluj', undefined, undefined, 'group-institutions'],
      ['entitySearch', 'Cluj', undefined, undefined],
    ])
  })

  it('lets a shared search finish when the field goes away, as before, and cancels a source\'s', async () => {
    const { Wrapper } = createWrapper()
    const signals: (AbortSignal | undefined)[] = []
    const source = {
      key: 'group-institutions',
      search: (_term: string, _limit: number, signal?: AbortSignal) => {
        signals.push(signal)
        return new Promise<never>(() => undefined)
      },
    }
    const withSource = renderHook(() => useEntitySearch({ source }), { wrapper: Wrapper })
    act(() => {
      withSource.result.current.setSearchTerm('Cluj')
    })
    await waitFor(() => {
      expect(signals).toHaveLength(1)
    })
    withSource.unmount()
    expect(signals[0]?.aborted).toBe(true)

    let answer: (nodes: unknown) => void = () => undefined
    searchEntitiesMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const { Wrapper: SharedWrapper, queryClient } = createWrapper()
    const shared = renderHook(() => useEntitySearch(), { wrapper: SharedWrapper })
    act(() => {
      shared.result.current.setSearchTerm('Cluj')
    })
    await waitFor(() => {
      expect(searchEntitiesMock).toHaveBeenCalledTimes(1)
    })
    shared.unmount()
    answer([{ cui: '4305857', name: 'Cluj-Napoca' }])
    await waitFor(() => {
      expect(queryClient.getQueryData(['entitySearch', 'Cluj', undefined, undefined])).toEqual([{ cui: '4305857', name: 'Cluj-Napoca' }])
    })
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
