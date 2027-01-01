import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  FIXTURE_RELEASE_ID,
  NEXT_FIXTURE_RELEASE_ID,
} from '../lib/pnrr-api-snapshot.fixture'
import { PNRR_DASHBOARD_RELEASE_HEADER } from '../lib/pnrr-overview-request'
import { attemptChunkRecovery } from '@/lib/chunk-recovery'
import { PnrrDashboardReleaseContext } from '../lib/pnrr-release-context'
import { pnrrLiveQueryKeys } from './use-pnrr-live-data'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { isUpdateAvailableError } from '@/lib/errors-utils'
import {
  exportPnrrCsv,
  PnrrDashboardReleaseMismatchError,
  usePnrrMapModel,
  usePnrrProjectDetail,
  usePnrrProjectPage,
} from './usePnrrData'

vi.mock('@/lib/chunk-recovery', () => ({ attemptChunkRecovery: vi.fn(() => false) }))

const fetchMock = vi.fn<typeof fetch>()

function answer(body: unknown, releaseId: string | null, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...(releaseId ? { [PNRR_DASHBOARD_RELEASE_HEADER]: releaseId } : {}),
    },
  })
}

function setup(initialReleaseId: string | null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let releaseId = initialReleaseId
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <PnrrDashboardReleaseContext value={releaseId}>
        {children}
      </PnrrDashboardReleaseContext>
    </QueryClientProvider>
  )
  return {
    queryClient,
    wrapper,
    setRelease: (next: string | null) => {
      releaseId = next
    },
  }
}

const page = (title: string) => ({
  rows: [{ id: `key:${title}`, title }],
  totalCount: 1,
  page: 1,
  pageSize: 25,
  totalPages: 1,
  sortBy: 'value',
  sortOrder: 'desc',
})

const requestedUrls = () =>
  fetchMock.mock.calls.map(([input]) => new URL(String(input), 'https://x.test'))

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the dashboard reads', () => {
  it('ask nothing until the release is known, then ask the server for that release only', async () => {
    fetchMock.mockResolvedValue(answer(page('a'), FIXTURE_RELEASE_ID))
    const { wrapper, setRelease } = setup(null)
    const { result, rerender } = renderHook(
      () => usePnrrProjectPage({ sortBy: 'title' }, { enabled: true }),
      { wrapper },
    )

    expect(fetchMock).not.toHaveBeenCalled()
    setRelease(FIXTURE_RELEASE_ID)
    rerender()

    await waitFor(() => expect(result.current.data?.rows).toHaveLength(1))
    const [url] = requestedUrls()
    expect(url?.pathname).toBe('/api/pnrr/overview')
    expect(url?.searchParams.get('release')).toBe(FIXTURE_RELEASE_ID)
    expect(url?.searchParams.get('part')).toBe('projects')
    expect(url?.searchParams.get('sortBy')).toBe('title')
    // The release names the data; there is no file-set version.
    expect(url?.searchParams.has('v')).toBe(false)
  })

  it('re-reads the release, and shows nothing, when the server has switched releases', async () => {
    fetchMock.mockResolvedValue(
      answer({ error: 'release_mismatch', releaseId: NEXT_FIXTURE_RELEASE_ID }, null, 409),
    )
    const { wrapper, queryClient } = setup(FIXTURE_RELEASE_ID)
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(
      () => usePnrrProjectPage({}, { enabled: true }),
      { wrapper },
    )

    await waitFor(() =>
      expect(result.current.error).toBeInstanceOf(PnrrDashboardReleaseMismatchError),
    )
    expect(result.current.data).toBeUndefined()
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: pnrrLiveQueryKeys.status(),
    })
    // Not retried against the old release.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refuses an answer built from another release than the one asked for', async () => {
    fetchMock.mockResolvedValue(answer(page('other'), NEXT_FIXTURE_RELEASE_ID))
    const { wrapper } = setup(FIXTURE_RELEASE_ID)
    const { result } = renderHook(
      () => usePnrrProjectPage({}, { enabled: true }),
      { wrapper },
    )

    await waitFor(() =>
      expect(result.current.error).toBeInstanceOf(PnrrDashboardReleaseMismatchError),
    )
    expect(result.current.data).toBeUndefined()
  })

  it('never reads the answer of a server of another version: one quiet reload, and a failed read where that has been tried', async () => {
    const otherVersion = () => new Response(JSON.stringify({ rows: 'of another shape' }), { status: 200, headers: { 'x-pnrr-release-id': FIXTURE_RELEASE_ID } })
    fetchMock.mockImplementation(async () => otherVersion())
    const read = () => renderHook(() => usePnrrProjectPage({}, { enabled: true }), { wrapper: setup(FIXTURE_RELEASE_ID).wrapper }).result

    const tried = read()
    await waitFor(() => expect(tried.current.isError).toBe(true))
    expect(tried.current.data).toBeUndefined()
    expect(isUpdateAvailableError(tried.current.error)).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // While the page reloads it goes on loading; a reload that does not come is a failed read.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      vi.mocked(attemptChunkRecovery).mockReturnValueOnce(true)
      const reloading = read()
      await waitFor(() => expect(attemptChunkRecovery).toHaveBeenCalledTimes(2))
      await vi.advanceTimersByTimeAsync(5_000)
      expect(reloading.current.isLoading).toBe(true)
      await vi.advanceTimersByTimeAsync(5_000)
      await waitFor(() => expect(reloading.current.isError).toBe(true))
    } finally {
      vi.useRealTimers()
    }
  })

  it('moves every key to the new release and never shows the old release in its place', async () => {
    fetchMock.mockImplementation(async (input) => {
      const releaseId = new URL(String(input), 'https://x.test').searchParams.get(
        'release',
      )
      return answer(page(releaseId ?? ''), releaseId)
    })
    const { wrapper, setRelease } = setup(FIXTURE_RELEASE_ID)
    const { result, rerender } = renderHook(
      () => usePnrrProjectPage({}, { enabled: true }),
      { wrapper },
    )
    await waitFor(() =>
      expect(result.current.data?.rows[0]?.title).toBe(FIXTURE_RELEASE_ID),
    )

    setRelease(NEXT_FIXTURE_RELEASE_ID)
    rerender()
    // While the new release loads, the old page is not kept as a placeholder.
    expect(result.current.data?.rows[0]?.title).not.toBe(FIXTURE_RELEASE_ID)

    await waitFor(() =>
      expect(result.current.data?.rows[0]?.title).toBe(NEXT_FIXTURE_RELEASE_ID),
    )
  })

  it('reads one project detail from the server', async () => {
    fetchMock.mockResolvedValue(
      answer({ project: { id: 'key:project-1' } }, FIXTURE_RELEASE_ID),
    )
    const { wrapper } = setup(FIXTURE_RELEASE_ID)
    const { result } = renderHook(() => usePnrrProjectDetail('key:project-1'), {
      wrapper,
    })

    await waitFor(() =>
      expect(result.current.data.project?.id).toBe('key:project-1'),
    )
    const [url] = requestedUrls()
    expect(url?.searchParams.get('part')).toBe('project')
    expect(url?.searchParams.get('projectId')).toBe('key:project-1')
    expect(url?.searchParams.get('release')).toBe(FIXTURE_RELEASE_ID)
  })
})

describe('past the first page (owner, 1 December 2026)', () => {
  const refusal = () =>
    new Response(JSON.stringify({ code: 'AUTH_REQUIRED' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    })

  it('reads a refused later page as the sign-in refusal, never retried, and keeps it for one visitor', async () => {
    fetchMock.mockResolvedValue(refusal())
    const { wrapper, queryClient } = setup(FIXTURE_RELEASE_ID)
    const { result } = renderHook(
      () => usePnrrProjectPage({ page: 2 }, { enabled: true }),
      { wrapper },
    )

    await waitFor(() =>
      expect(result.current.error).toBeInstanceOf(ApiAuthRequiredError),
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(requestedUrls()[0]?.searchParams.get('page')).toBe('2')
    const [later] = queryClient.getQueryCache().findAll({ queryKey: ['pnrr-dashboard'] })
    expect(later?.meta).toEqual({ authScoped: true })
  })

  it('leaves a first page for everyone', async () => {
    fetchMock.mockResolvedValue(answer(page('a'), FIXTURE_RELEASE_ID))
    const { wrapper, queryClient } = setup(FIXTURE_RELEASE_ID)
    const { result } = renderHook(
      () => usePnrrProjectPage({ page: 1 }, { enabled: true }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.data?.rows).toHaveLength(1))
    const [first] = queryClient.getQueryCache().findAll({ queryKey: ['pnrr-dashboard'] })
    expect(first?.meta).toBeUndefined()
  })

  it('raises a refused CSV export as the sign-in refusal', async () => {
    fetchMock.mockResolvedValue(refusal())
    const { queryClient } = setup(FIXTURE_RELEASE_ID)

    await expect(
      exportPnrrCsv({ queryClient, search: {}, releaseId: FIXTURE_RELEASE_ID }),
    ).rejects.toBeInstanceOf(ApiAuthRequiredError)
  })

  it('ask again for a per-resident map that came without its population, and keep a complete one', async () => {
    const map = (populationYears?: object) => ({ mapModel: { seriesId: 'per-capita', populationYears } })
    fetchMock.mockImplementation(async () => answer(map(), FIXTURE_RELEASE_ID))
    const { wrapper } = setup(FIXTURE_RELEASE_ID)
    const show = async () => {
      const { result, unmount } = renderHook(() => usePnrrMapModel({}, 'per-capita'), { wrapper })
      await waitFor(() => expect(result.current.isFetching).toBe(false))
      unmount()
      return result.current.data
    }

    await show()
    fetchMock.mockImplementation(async () => answer(map({ year: 2026, sectorsYear: null }), FIXTURE_RELEASE_ID))
    expect((await show())?.mapModel.populationYears).toBeDefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)

    await show()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('ask again by themselves while a per-resident map without its population stays open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const map = (populationYears?: object) => ({ mapModel: { seriesId: 'per-capita', populationYears } })
      fetchMock.mockImplementationOnce(async () => answer(map(), FIXTURE_RELEASE_ID))
      fetchMock.mockImplementation(async () => answer(map({ year: 2026, sectorsYear: null }), FIXTURE_RELEASE_ID))
      const { wrapper } = setup(FIXTURE_RELEASE_ID)
      const { result } = renderHook(() => usePnrrMapModel({}, 'per-capita'), { wrapper })
      await waitFor(() => expect(result.current.data).toBeDefined())
      expect(fetchMock).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(31_000)
      await waitFor(() => expect(result.current.data?.mapModel.populationYears).toBeDefined())
      await vi.advanceTimersByTimeAsync(120_000)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

