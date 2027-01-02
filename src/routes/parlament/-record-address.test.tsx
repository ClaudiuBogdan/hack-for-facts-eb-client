import { act } from 'react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider, type AnyRoute } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { trackReaderInput } from '@/lib/reader-input'
import { paintBeforeReaderNavigation } from '@/lib/reader-navigation'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { render, screen, waitFor } from '@/test/test-utils'
import { Route as CommitteeRoute } from './comisii/$committeeKey.lazy'
import { Route as InitiativesRoute } from './membri/$memberId/initiative.lazy'

/** The record pages' routes on a router of their own: what reaches the address, and whose address it is. */

const written = vi.hoisted(() => ({ bills: (_change: { q?: string; stadiu?: string }) => {}, page: (_page: number) => {} }))
vi.mock('@/features/parliament/components/parliament-committee-detail-page', () => ({
  ParliamentCommitteeDetailPage: ({ onBills }: { onBills: typeof written.bills }) => {
    written.bills = onBills
    return <h1>Comisia</h1>
  },
}))
vi.mock('@/features/parliament/components/member-profile-tab-page', () => ({ MemberProfileTabPage: ({ render: tab }: { render: (member: object) => React.ReactNode }) => tab({}) }))
vi.mock('@/features/parliament/components/member-initiative-tab', () => ({
  MemberInitiativeTab: ({ onPage }: { onPage: typeof written.page }) => {
    written.page = onPage
    return <h1>Inițiative</h1>
  },
}))

/** Opens the address, then leaves for a page still loading; `arrive` lets it finish. */
async function open(address: string) {
  let arrive = () => {}
  const root = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const routes = [
    createRoute({ getParentRoute: () => root, path: '/parlament/comisii/$committeeKey' }).lazy(async () => CommitteeRoute as never),
    createRoute({ getParentRoute: () => root, path: '/parlament/membri/$memberId/initiative' }).lazy(async () => InitiativesRoute as never),
    createRoute({ getParentRoute: () => root, path: '/parlament/membri/$memberId/voturi', loader: () => new Promise<void>((resolve) => { arrive = resolve }), component: () => <h1>Voturi</h1> }),
  ]
  const router = createRouter({ routeTree: root.addChildren(routes as readonly AnyRoute[]), history: createMemoryHistory({ initialEntries: [address] }), parseSearch: parseAppSearch, stringifySearch: stringifyAppSearch })
  await router.load()
  render(<RouterProvider router={router as never} />)
  const leave = async () => {
    act(() => void router.navigate({ to: '/parlament/membri/1%3A2024%3A2/voturi' } as never))
    await waitFor(() => expect(router.latestLocation.pathname).toMatch(/voturi$/u))
  }
  return { router, leave, arrive: () => arrive() }
}

describe('a record page writes its choice into its own address only', () => {
  beforeEach(() => void vi.clearAllMocks())

  it.each(['/parlament/comisii/camera_deputatilor%3Abuget%7C2024', '/parlament/comisii/camera_deputatilor:buget|2024?lang=en'])('a committee: the words, however its key is spelt (%s)', async (address) => {
    const { router } = await open(address)
    expect(await screen.findByRole('heading', { name: 'Comisia' })).toBeInTheDocument()
    act(() => written.bills({ q: 'buget' }))
    await waitFor(() => expect(router.latestLocation.search).toMatchObject({ q: 'buget' }))
    expect(router.latestLocation.search).toMatchObject(address.includes('lang') ? { lang: 'en' } : {})
  })

  it('a committee: words still being typed when the reader left do not land on the next page', async () => {
    const { router, leave, arrive } = await open('/parlament/comisii/camera_deputatilor%3Abuget%7C2024')
    await screen.findByRole('heading', { name: 'Comisia' })
    await leave()
    // The next page is still loading: this one is on screen, and its timer runs out.
    expect(screen.getByRole('heading', { name: 'Comisia' })).toBeInTheDocument()
    act(() => written.bills({ q: 'buget' }))
    await act(async () => arrive())
    expect(await screen.findByRole('heading', { name: 'Voturi' })).toBeInTheDocument()
    expect(router.latestLocation.search).toEqual({})
  })

  it('a member’s initiatives: the page is written, but not into another tab of the same member', async () => {
    const { router, leave, arrive } = await open('/parlament/membri/1%3A2024%3A2/initiative?page=99')
    await screen.findByRole('heading', { name: 'Inițiative' })
    act(() => written.page(3))
    await waitFor(() => expect(router.latestLocation.search).toEqual({ page: 3 }))
    await leave()
    act(() => written.page(2))
    await act(async () => arrive())
    expect(await screen.findByRole('heading', { name: 'Voturi' })).toBeInTheDocument()
    expect(router.latestLocation.search).toEqual({})
  })

  it('a committee: a choice made while the way to another page still waits for its key does not land there', async () => {
    const { router, arrive } = await open('/parlament/comisii/camera_deputatilor%3Abuget%7C2024')
    await screen.findByRole('heading', { name: 'Comisia' })
    // As the app does: a reader's navigation waits for the press that started it to be painted.
    paintBeforeReaderNavigation(router)
    const stop = trackReaderInput({ isTrusted: () => true })
    const press = () => act(() => void window.dispatchEvent(new MouseEvent('click')))
    press()
    void router.navigate({ to: '/parlament/membri/1%3A2024%3A2/voturi' } as never)
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    press()
    written.bills({ stadiu: 'respins' })
    expect(router.latestLocation.pathname).toMatch(/comisii/u)
    await waitFor(() => expect(router.latestLocation.pathname).toMatch(/voturi$/u))
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    await act(async () => arrive())
    expect(await screen.findByRole('heading', { name: 'Voturi' })).toBeInTheDocument()
    expect(router.latestLocation.search).toEqual({})
    stop()
  })
})
