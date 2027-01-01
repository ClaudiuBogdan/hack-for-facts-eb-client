import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { portfolioFixture } from '@/features/public-enterprises/lib/test/portfolio-fixture'
import { largestProjects, orderStatuses, pnrrStatusLabel, pnrrTone, SEVERAL_STATES, sumDecimals, useEntityEnterprises, useEntityPnrr } from './entity-connected-data'

const portfolio = vi.hoisted(() => ({ has: true, fetch: vi.fn() }))
vi.mock('@/features/public-enterprises/lib/authority-portfolio-links', () => ({ hasPortfolio: () => portfolio.has }))
vi.mock('@/features/public-enterprises/api/authority-portfolio-api', () => ({ fetchAuthorityPortfolio: portfolio.fetch }))

type Read = { data?: unknown; isError?: boolean; isPending?: boolean; refetch?: () => void }
const pnrr = vi.hoisted(() => ({ status: {} as Read, facets: {} as Read, projects: {} as Read, profile: {} as Read, projectsInput: undefined as unknown }))
vi.mock('@/features/pnrr/hooks/use-pnrr-live-data', () => ({
  usePnrrLiveStatus: () => pnrr.status,
  usePnrrLiveProjectFacets: () => pnrr.facets,
  usePnrrLiveProjects: (input: unknown) => {
    pnrr.projectsInput = input
    return pnrr.projects
  },
  usePnrrLiveOrganizationProfile: () => pnrr.profile,
}))

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)

const servedRelease = { pnrrCurrentRelease: { state: 'published', lanes: [], sourceSnapshotAt: '2026-10-15' }, pnrrCapabilities: [{ id: 'organizations', state: 'abstained' }] }
const project = (projectKey: string, value: string | null) => ({
  projectKey,
  totalValueRon: value,
  physicalProgressRatio: 0.5,
  financialProgressRatio: 0.25,
  status: 'ÎN IMPLEMENTARE',
})

describe('entity-connected-data helpers', () => {
  it('sums one beneficiary’s values in whole bani, without the source’s float noise', () => {
    expect(sumDecimals(['5726071.119999999', '0.01'])).toBe('5726071.13')
  })

  it('reads MIPE’s status words: done, running, early, else unknown, in the page’s casing', () => {
    expect(pnrrTone('FINALIZAT')).toBe('done')
    expect(pnrrTone('ÎN IMPLEMENTARE (sub 30%)')).toBe('early')
    expect(pnrrTone('ÎN IMPLEMENTARE')).toBe('running')
    expect(pnrrTone('x')).toBe('unknown')
    expect(pnrrStatusLabel('ÎN IMPLEMENTARE (sub 30%)')).toBe('În implementare (sub 30%)')
  })

  it('orders statuses done, running, early, unknown, then by count; projects with no value go last', () => {
    const statuses = [
      { value: 'X', count: 9 },
      { value: 'ÎN IMPLEMENTARE (sub 30%)', count: 3 },
      { value: 'ÎN IMPLEMENTARE', count: 13 },
      { value: 'FINALIZAT', count: 7 },
    ]
    expect(orderStatuses(statuses).map((status) => status.value)).toEqual(['FINALIZAT', 'ÎN IMPLEMENTARE', 'ÎN IMPLEMENTARE (sub 30%)', 'X'])
    expect(largestProjects([project('a', null), project('b', '10'), project('c', '20')] as never).map((row) => row.projectKey)).toEqual(['c', 'b', 'a'])
  })
})

describe('useEntityEnterprises', () => {
  beforeEach(() => {
    portfolio.has = true
    portfolio.fetch.mockReset()
  })

  it('reads nothing for an institution with no portfolio: no part appears', () => {
    portfolio.has = false
    const { result } = renderHook(() => useEntityEnterprises('4406347'), { wrapper })
    expect(result.current).toEqual({ kind: 'none' })
    expect(portfolio.fetch).not.toHaveBeenCalled()
  })

  it('gives the portfolio’s rows and counts once read', async () => {
    portfolio.fetch.mockResolvedValue(portfolioFixture('4374474'))
    const { result } = renderHook(() => useEntityEnterprises('4374474'), { wrapper })
    await waitFor(() => expect(result.current.kind).toBe('ready'))
    const ready = result.current as Extract<typeof result.current, { kind: 'ready' }>
    expect(ready.data.rows.length).toBe(portfolioFixture('4374474').enterprises.length)
    expect(ready.data.figures.filed).toBeGreaterThanOrEqual(0)
  })

  it('says a portfolio with no enterprises is none, and a failed read is an error', async () => {
    portfolio.fetch.mockResolvedValue(portfolioFixture('4374474', { enterprises: [] }))
    const empty = renderHook(() => useEntityEnterprises('4374474'), { wrapper })
    await waitFor(() => expect(empty.result.current.kind).toBe('none'))
    portfolio.fetch.mockRejectedValue(new Error('down'))
    const failed = renderHook(() => useEntityEnterprises('4374474'), { wrapper })
    await waitFor(() => expect(failed.result.current.kind).toBe('error'))
  })
})

describe('useEntityPnrr', () => {
  beforeEach(() => {
    pnrr.status = { data: servedRelease }
    pnrr.facets = { data: { totalCount: 2, statuses: [{ value: 'FINALIZAT', count: 2 }] } }
    pnrr.projects = { data: { edges: [{ node: project('a', '10.5') }, { node: project('b', '20') }], pageInfo: { hasNextPage: false } } }
    pnrr.profile = {}
  })

  it('gives the beneficiary’s own totals: projects, value summed over its rows, payments withheld by this release', () => {
    const { result } = renderHook(() => useEntityPnrr('4270740'), { wrapper })
    const ready = result.current as Extract<typeof result.current, { kind: 'ready' }>
    expect(ready.kind).toBe('ready')
    expect(ready.data.projectCount).toBe(2)
    expect(ready.data.value).toEqual({ value: '30.50', covered: 2, complete: true })
    expect(ready.data.paid).toEqual({ kind: 'withheld' })
  })

  it('counts a project with rows in two states once, apart, so that the parts add up to the projects', () => {
    const statuses = [{ value: 'FINALIZAT', count: 1 }, { value: 'ÎN IMPLEMENTARE', count: 2 }]
    const partsOf = () => (renderHook(() => useEntityPnrr('2842889'), { wrapper }).result.current as { readonly data: { readonly statuses: unknown } }).data.statuses
    pnrr.facets = { data: { totalCount: 2, statuses } }
    pnrr.projects = { data: { edges: [{ node: project('a', '10.5') }, { node: { ...project('b', '20'), status: null } }], pageInfo: { hasNextPage: false } } }
    expect(partsOf()).toEqual([{ value: 'ÎN IMPLEMENTARE', count: 1 }, { value: SEVERAL_STATES, count: 1 }])

    // Until the list is read, or where it is cut, no parts rather than parts that add up to more.
    pnrr.projects = { isPending: true }
    expect(partsOf()).toEqual([])
    pnrr.projects = { data: { edges: [{ node: project('a', '10.5') }], pageInfo: { hasNextPage: true } } }
    expect(partsOf()).toEqual([])
    // Every project in one state: the counts are right as they come.
    pnrr.facets = { data: { totalCount: 3, statuses } }
    expect(partsOf()).toEqual(statuses)
  })

  it('reads the project list only once the facets name some projects', () => {
    pnrr.facets = { data: { totalCount: 0, statuses: [] } }
    renderHook(() => useEntityPnrr('4406347'), { wrapper })
    expect(pnrr.projectsInput).toMatchObject({ enabled: false })
    pnrr.facets = { data: { totalCount: 2, statuses: [] } }
    renderHook(() => useEntityPnrr('4270740'), { wrapper })
    expect(pnrr.projectsInput).toMatchObject({ enabled: true })
  })

  it('is none with no projects; an abstaining release is not read (never „none"); an error when the status or facets fail', () => {
    pnrr.facets = { data: { totalCount: 0, statuses: [] } }
    expect(renderHook(() => useEntityPnrr('4406347'), { wrapper }).result.current).toEqual({ kind: 'none' })
    pnrr.facets = { data: { totalCount: 2, statuses: [] } }
    pnrr.status = { data: { ...servedRelease, pnrrCurrentRelease: { ...servedRelease.pnrrCurrentRelease, state: 'abstained' } }, refetch: vi.fn() }
    expect(renderHook(() => useEntityPnrr('4270740'), { wrapper }).result.current.kind).toBe('error')
    pnrr.status = { isError: true, refetch: vi.fn() }
    expect(renderHook(() => useEntityPnrr('4270740'), { wrapper }).result.current.kind).toBe('error')
    pnrr.status = { data: servedRelease }
    pnrr.facets = { isError: true, refetch: vi.fn() }
    expect(renderHook(() => useEntityPnrr('4270740'), { wrapper }).result.current.kind).toBe('error')
  })
})
