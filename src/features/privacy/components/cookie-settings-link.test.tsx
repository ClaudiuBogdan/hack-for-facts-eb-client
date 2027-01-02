import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { Outlet, RouterProvider, createMemoryHistory, createRootRouteWithContext, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { sanitizeRedirect } from '../lib/safe-redirect'
import { useCookieSettingsReturnTarget } from '../hooks/use-cookie-settings-return-target'
import { CookieSettingsLink } from './cookie-settings-link'

/**
 * The cookie settings link on the real router (gsc-duplicates-20261207): its address is `/cookies`, in the reader's language,
 * on the server and in the browser, so no page publishes a crawlable `/cookies?redirect=…` of its own; the way back
 * travels in the navigation's history state, and the page still reads an old `?redirect=` link.
 */

/** What `/cookies` would send the reader back to, as the settings page reads it. */
function SettingsPage() {
  const target = useCookieSettingsReturnTarget()
  return (
    <div>
      <p data-testid="return">{target ?? 'none'}</p>
      <CookieSettingsLink>Setări cookie-uri</CookieSettingsLink>
    </div>
  )
}

/** `english` as the app's root says it: by `lang=en`, or by a learning page's path. */
function buildRouter(initial: string) {
  const root = createRootRouteWithContext<{ readonly locale: string }>()({ component: Outlet })
  const page = createRoute({
    getParentRoute: () => root,
    path: '$',
    component: () => <CookieSettingsLink>Setări cookie-uri</CookieSettingsLink>,
  })
  const cookies = createRoute({
    getParentRoute: () => root,
    path: 'cookies',
    validateSearch: (search: Record<string, unknown>) => ({ redirect: sanitizeRedirect(search.redirect) }),
    component: SettingsPage,
  })
  return createRouter({ routeTree: root.addChildren([cookies, page]), context: { locale: /[?&]lang=en|^\/en\//u.test(initial) ? 'en' : 'ro' }, history: createMemoryHistory({ initialEntries: [initial] }) })
}

async function open(initial: string) {
  const router = buildRouter(initial)
  render(<RouterProvider router={router} />)
  const link = await screen.findByRole('link', { name: 'Setări cookie-uri' })
  return { router, link }
}

describe('CookieSettingsLink', () => {
  it('links to /cookies in the reader’s language, nothing else, and carries the way back in the navigation', async () => {
    const { link } = await open('/achizitii?an=2025&lang=en')
    expect(link).toHaveAttribute('href', '/cookies?lang=en')

    await act(async () => {
      fireEvent.click(link)
    })
    expect(await screen.findByTestId('return')).toHaveTextContent('/achizitii?an=2025&lang=en')
  })

  it.each([
    ['/achizitii?an=2025', '/cookies'],
    ['/achizitii?an=2025&lang=en', '/cookies?lang=en'],
    ['/en/learning/budget', '/cookies?lang=en'],
    // One address per language and no more: nothing else of an address goes along, not even another language.
    ['/achizitii?lang=ro', '/cookies'],
    ['/achizitii?lang=zz', '/cookies'],
  ])('server-renders the same address, from %s: %s', async (from, address) => {
    const router = buildRouter(from)
    await router.load()
    const html = renderToString(<RouterProvider router={router} />)
    expect(html).toContain(`href="${address}"`)
    expect(html).not.toContain('redirect')
  })

  it('carries no way back to an address holding a personal code (PRJ-DMHY, CSEO-033)', async () => {
    const personal = ['12345', '67890', '123'].join('')
    const { link } = await open(`/companies/${personal}`)
    expect(link).toHaveAttribute('href', '/cookies')

    await act(async () => {
      fireEvent.click(link)
    })
    expect(await screen.findByTestId('return')).toHaveTextContent('none')
  })

  it('reads the way back of an old inbound link, and never nests the settings page in itself', async () => {
    await open('/cookies?redirect=%2Fachizitii%3Fan%3D2025')
    expect(screen.getByTestId('return')).toHaveTextContent('/achizitii?an=2025')

    // The settings page's own link to itself: still the plain address, and the way back is the one it already had.
    const self = screen.getByRole('link', { name: 'Setări cookie-uri' })
    expect(self).toHaveAttribute('href', '/cookies')
    await act(async () => {
      fireEvent.click(self)
    })
    expect(screen.getByTestId('return')).toHaveTextContent('/achizitii?an=2025')
  })

  it('refuses an old inbound link that points the settings page at itself', async () => {
    await open(`/cookies?redirect=${encodeURIComponent('/cookies?redirect=%2Fachizitii')}`)
    expect(screen.getByTestId('return')).toHaveTextContent('none')
  })
})
