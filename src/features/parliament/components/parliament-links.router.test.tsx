import { renderToString } from 'react-dom/server'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { BillRouteLayout } from './bill-route-layout'
import { MemberProfileRouteLayout } from './member-profile-route-layout'
import { ParliamentGroupDetailSkeleton } from './parliament-group-detail-skeleton'
import { ParliamentLoadErrorPage } from './parliament-load-error-page'
import { ParliamentVoteNotFoundPage } from './parliament-not-found-page'
import { VoteChamberVoteCard } from './vote-chamber-vote-card'
import { ParliamentTabNav } from './parliament-tab-nav'

/**
 * Parliament's links on the real router, not a mocked `Link`. The router marks a link current by path prefix, so a
 * link to `/parlament` (or to a list) said `aria-current="page"` on every page under it once it lost its `?tab=`.
 * Each of these pages sits under the lists its links lead to; none of those links may be current, and each keeps the
 * language.
 */
function routerAt(address: string, page: () => ReactNode, isServer = false) {
  const root = createRootRoute({ component: Outlet })
  const home = createRoute({ getParentRoute: () => root, path: '/', component: () => null })
  const parliament = createRoute({ getParentRoute: () => root, path: 'parlament', component: Outlet })
  const parliamentIndex = createRoute({ getParentRoute: () => parliament, path: '/', component: () => null })
  const record = createRoute({ getParentRoute: () => parliament, path: '$section/$', component: page })
  return createRouter({
    isServer,
    routeTree: root.addChildren([home, parliament.addChildren([parliamentIndex, record])]),
    history: createMemoryHistory({ initialEntries: [address] }),
  })
}

function renderAt(address: string, page: () => ReactNode) {
  return render(<RouterProvider router={routerAt(address, page)} />)
}

async function linksOf(name: string | RegExp) {
  return screen.findAllByRole('link', { name })
}

function currentLinks() {
  return screen.queryAllByRole('link').filter((link) => link.getAttribute('aria-current') !== null)
}

describe('Parliament links on the real router', () => {
  it('a vote 404: the way back and „Toate voturile" are not current, and keep the language', async () => {
    renderAt('/parlament/voturi/camera/12?lang=en&alegere=pentru', () => <ParliamentVoteNotFoundPage chamber="camera" voteId="12" />)

    const all = (await linksOf('Toate voturile'))[0]
    expect(all).toHaveAttribute('href', '/parlament/voturi?lang=en')
    expect(screen.getByRole('link', { name: 'Voturi în Camera Deputaților' })).toHaveAttribute('href', '/parlament/voturi?chamber=camera&lang=en')
    expect(screen.getByRole('link', { name: /Înapoi la Parlament/ })).toHaveAttribute('href', '/parlament?lang=en')
    expect(currentLinks()).toEqual([])
  })

  it('a group page: neither Parlament nor the members list is current', async () => {
    renderAt('/parlament/grupuri/psd-camera?lang=en', () => <ParliamentGroupDetailSkeleton />)

    expect((await linksOf('Parlament'))[0]).toHaveAttribute('href', '/parlament?lang=en')
    expect(screen.getByRole('link', { name: 'Grupuri' })).toHaveAttribute('href', '/parlament/grupuri?lang=en')
    expect(currentLinks()).toEqual([])
  })

  it('a committee read that failed: the band’s Parlament link is not current', async () => {
    renderAt('/parlament/comisii/cdep-1', () => <ParliamentLoadErrorPage title="Comisia nu a putut fi încărcată" description="Reîncearcă." />)

    expect((await linksOf('Parlament'))[0]).toHaveAttribute('href', '/parlament')
    expect(currentLinks()).toEqual([])
  })

  it('the old shell’s tab row: Prezentare is not current on a sitting, and each entry keeps the language', async () => {
    renderAt('/parlament/stenograme/sedinte/cdep-2026-1?lang=en', () => <ParliamentTabNav activeTab="stenograme" />)

    const main = (await linksOf('Prezentare'))[0]
    expect(main).toHaveAttribute('href', '/parlament?lang=en')
    expect(main).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Stenograme' })).toHaveAttribute('href', '/parlament/stenograme?lang=en')
    // The section the sitting belongs to stays the one the row marks.
    expect(currentLinks().map((link) => link.textContent)).toEqual(['Stenograme'])
  })
})

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentBillDetail: () => ({ isPending: true, isLoading: false }),
  useParliamentMember: () => ({ isPending: true, isLoading: false }),
}))

it('keeps bill navigation usable in English while the first read is paused', async () => {
  renderAt('/parlament/proiecte/b1?lang=en&q=x', () => <BillRouteLayout billId="b1" />)
  expect(await screen.findByLabelText('Se încarcă proiectul de lege')).toHaveAttribute('aria-busy', 'true')
  for (const link of screen.getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/\?lang=en$/)
})

it('keeps member navigation usable in English while the first read is paused', async () => {
  renderAt('/parlament/membri/m1?lang=en&q=x', () => <MemberProfileRouteLayout memberId="m1" />)
  expect(await screen.findByLabelText('Se încarcă profilul parlamentarului')).toHaveAttribute('aria-busy', 'true')
  for (const link of screen.getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/\?lang=en$/)
})

it('takes the language from a bill to its related division', async () => {
  const address = '/parlament/proiecte/b1/voturi?lang=en&q=x'
  const card = () => (
    <VoteChamberVoteCard
      billContext={{}}
      vote={{
        voteId: 'cdep:1', chamber: 'camera', title: 'Vot final', heldAt: '2026-03-20',
        voteType: 'deschis', outcome: 'adoptat', outcomeLabel: 'Adoptat', tally: { pentru: 5, impotriva: 1 },
      }}
    />
  )
  const server = routerAt(address, card, true)
  await server.load()
  const href = '/parlament/voturi/camera/cdep%3A1?lang=en'
  expect(renderToString(<RouterProvider router={server} />)).toContain(`href="${href}"`)
  renderAt(address, card)
  expect(await screen.findByRole('link')).toHaveAttribute('href', href)
})
