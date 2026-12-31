import { createMemoryHistory, createRootRouteWithContext, createRouter, RouterProvider } from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

/** The page of a short link that the server could not read: it waits, and the browser reads the link once more and opens it. */
const page = vi.hoisted(() => ({ server: true, open: vi.fn(async () => undefined) }))
vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus: vi.fn() }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => page.server }))
vi.mock('@/lib/auth', () => ({ hasAuthSession: async () => false }))
vi.mock('@/config/env', () => ({ env: {}, getSiteUrl: () => 'https://transparenta.eu', getApiBaseUrl: () => 'https://api.test' }))
vi.mock('@/lib/share-redirect', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/share-redirect')>()), navigateShareRedirect: page.open }))
vi.spyOn(console, 'error').mockImplementation(() => undefined)

type Built = { update: (options: object) => never }
async function unreadPage() {
  const { Route } = await import('./share.$code')
  const root = createRootRouteWithContext<{ siteUrl: string; locale: string }>()()
  const router = createRouter({
    routeTree: root.addChildren([(Route as unknown as Built).update({ id: '/share/$code', path: '/share/$code', getParentRoute: () => root })]),
    history: createMemoryHistory({ initialEntries: ['/share/abc123'] }),
    context: { siteUrl: 'https://transparenta.eu', locale: 'ro' },
    // Only the page itself may read again here, not the router on its own account.
    defaultStaleTime: Infinity,
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('bad gateway', { status: 502 })))
  page.server = true
  await router.load()
  return router
}

describe('the page of a short link that could not be read', () => {
  it('reads the link again in the browser and opens it', async () => {
    const router = await unreadPage()
    page.server = false
    // A page that came from the server: the router does not load it again on its own as it starts.
    router.ssr = { manifest: undefined }
    const asked = vi.fn(async () => Response.json({ ok: true, data: { url: 'https://transparenta.eu/entities/4305857' } }))
    vi.stubGlobal('fetch', asked)
    render(<RouterProvider router={router as never} />)

    expect(screen.getByText('Preparing your share link...')).toBeInTheDocument()
    await waitFor(() => expect(page.open).toHaveBeenCalledOnce())
    expect(page.open).toHaveBeenCalledWith(expect.objectContaining({ redirectUrl: expect.stringMatching(/\/entities\/4305857$/u) }))
    expect(asked).toHaveBeenCalledOnce()
  })

  it('gives a reader without JavaScript a link that asks once more', async () => {
    const html = renderToString(<RouterProvider router={(await unreadPage()) as never} />)
    expect(html).toMatch(/<noscript>.*<a href="\/share\/abc123"/su)
  })
})
