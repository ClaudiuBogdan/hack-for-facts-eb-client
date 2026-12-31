import type { ReactNode } from 'react'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClientProvider } from '@tanstack/react-query'
import { createTestQueryClient, render, screen, within } from '@/test/test-utils'
import { copyrightYears } from './footer-copyright'

const state = vi.hoisted(() => ({
  english: false,
  pathname: '/',
  searchStr: '',
  sentryConsent: false,
  sentryFeedbackEnabled: true,
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  // The real search codec: the cookie settings link checks its way back with it.
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useMatches: () => state.english,
  Link: ({
    children,
    to,
    search,
    state: navigationState,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly search?: Record<string, string>
    readonly state?: object
  }) => {
    const query = search ? `?${new URLSearchParams(search).toString()}` : ''
    return (
      <a href={`${to}${query}`} data-state={navigationState ? JSON.stringify(navigationState) : undefined} {...props}>
        {children}
      </a>
    )
  },
  useLocation: (options?: { select: (location: { pathname: string }) => boolean }) => {
    const location = { pathname: state.pathname, searchStr: state.searchStr }
    return options ? options.select(location) : location
  },
}))

vi.mock('@/hooks/useSentryConsent', () => ({
  useSentryConsent: () => state.sentryConsent,
}))

// The footer is "in view" at once, so the status dot reads its feed.
vi.mock('react-intersection-observer', () => ({
  useInView: () => ({ ref: () => {}, inView: true }),
}))

const statusFeed = (state: string) =>
  vi.fn(async () => new Response(JSON.stringify({ data: { attributes: { aggregate_state: state } } })))

const openSentryFeedback = vi.fn()
vi.mock('@/lib/sentry', () => ({
  get isSentryFeedbackEnabled() { return state.sentryFeedbackEnabled },
  openSentryFeedback: () => openSentryFeedback(),
}))

describe('AppFooter', () => {
  beforeEach(() => {
    state.pathname = '/'
    state.searchStr = ''
    state.english = false
    state.sentryConsent = false
    openSentryFeedback.mockClear()
    vi.stubGlobal('fetch', statusFeed('operational'))
  })

  it('links English readers to the translated MCP guide', async () => {
    state.english = true
    const { AppFooter } = await import('./AppFooter')
    render(<AppFooter />)
    expect(screen.getByRole('link', { name: 'Transparenta MCP' })).toHaveAttribute('href', '/connect/mcp?lang=en')
  })

  it('keeps an English reader in English on every page of the site it links, and a Romanian address bare', async () => {
    const { AppFooter } = await import('./AppFooter')
    const ours = () => screen.getAllByRole('link').map((link) => link.getAttribute('href') ?? '').filter((href) => href.startsWith('/')).sort()
    const { unmount } = render(<AppFooter />)
    expect(ours()).toEqual(['/connect/mcp', '/cookie-policy', '/cookies', '/privacy', '/terms'])
    unmount()
    state.english = true
    render(<AppFooter />)
    expect(ours()).toEqual(['/connect/mcp?lang=en', '/cookie-policy?lang=en', '/cookies?lang=en', '/privacy?lang=en', '/terms?lang=en'])
  })

  it('waits for visible artwork on a public map and restores the normal margin on navigation', async () => {
    const { AppFooter } = await import('./AppFooter')
    const margins: string[] = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(_callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        if (options?.rootMargin) margins.push(options.rootMargin)
      }
      observe() {}
      disconnect() {}
    })
    state.pathname = '/maps/public/example'
    const { rerender } = render(<AppFooter />)
    expect(margins[margins.length - 1]).toBe('0px')
    state.pathname = '/'
    rerender(<AppFooter />)
    expect(margins[margins.length - 1]).toBe('100% 0px')
  })

  it('offers one navigation landmark with the project and legal links, and no list of sections', async () => {
    const { AppFooter } = await import('./AppFooter')
    render(<AppFooter />)

    const navs = screen.getAllByRole('navigation')
    expect(navs).toHaveLength(1)
    const nav = within(navs[0])

    expect(nav.getAllByRole('link')).toHaveLength(9)
    expect(nav.getByRole('link', { name: 'Transparenta MCP' })).toHaveAttribute('href', '/connect/mcp')
    expect(nav.getByRole('link', { name: 'Politica de confidențialitate' })).toHaveAttribute('href', '/privacy')
    expect(nav.getByRole('link', { name: 'Termeni și condiții' })).toHaveAttribute('href', '/terms')
    expect(nav.getByRole('link', { name: 'Politica de cookie-uri' })).toHaveAttribute('href', '/cookie-policy')

    // Mail opens in place; pages elsewhere open in a new tab.
    const contact = nav.getByRole('link', { name: 'Contact' })
    expect(contact).toHaveAttribute('href', 'mailto:contact@transparenta.eu')
    expect(contact).not.toHaveAttribute('target')
    expect(nav.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/claudiuconstantinbogdan/')
    const github = nav.getByRole('link', { name: 'Cod sursă pe GitHub' })
    expect(github).toHaveAttribute('href', 'https://github.com/ClaudiuBogdan/hack-for-facts-eb-client')
    expect(github).toHaveAttribute('target', '_blank')
    expect(github).toHaveAttribute('rel', 'noreferrer noopener')
    expect(nav.getByRole('link', { name: /^Stare sistem/ })).toHaveAttribute('href', 'https://status.transparenta.eu')
  })

  it('links to the cookie settings at their one address, and sends the reader back through the navigation', async () => {
    state.pathname = '/achizitii'
    state.searchStr = '?an=2025'
    const { AppFooter } = await import('./AppFooter')
    render(<AppFooter />)

    const settings = screen.getByRole('link', { name: 'Setări cookie-uri' })
    expect(settings).toHaveAttribute('href', '/cookies')
    expect(JSON.parse(settings.getAttribute('data-state') ?? '{}')).toEqual({ cookiesReturn: '/achizitii?an=2025' })
  })

  it('carries no address holding a personal code back from the cookie settings (PRJ-DMHY, CSEO-033)', async () => {
    state.pathname = '/companies/1234567890123'
    state.searchStr = ''
    const { AppFooter } = await import('./AppFooter')
    render(<AppFooter />)

    const settings = screen.getByRole('link', { name: 'Setări cookie-uri' })
    expect(settings).toHaveAttribute('href', '/cookies')
    expect(settings).not.toHaveAttribute('data-state')
  })

  it('names no data source: every page names its own', async () => {
    state.pathname = '/pnrr/proiecte'
    const { AppFooter } = await import('./AppFooter')
    render(<AppFooter />)
    expect(screen.queryByRole('link', { name: /mfinante|mfe\.gov/ })).not.toBeInTheDocument()
  })

  it('shows the state the status page reports, and none it could not read', async () => {
    const { AppFooter } = await import('./AppFooter')
    // Fresh clients: the state is kept for five minutes on a shared one.
    const first = render(<AppFooter />, { queryClient: createTestQueryClient() })
    const link = await screen.findByRole('link', { name: 'Stare sistem: funcțional' })
    expect(link.querySelector('[data-system-state]')).toHaveAttribute('data-system-state', 'operational')
    // Green needs no word on screen; any other state is written out.
    expect(link.querySelector('.sr-only')).toHaveTextContent(': funcțional')
    expect(fetch).toHaveBeenCalledWith('https://status.transparenta.eu/index.json')
    first.unmount()

    vi.stubGlobal('fetch', statusFeed('downtime'))
    const down = render(<AppFooter />, { queryClient: createTestQueryClient() })
    const downLink = await screen.findByRole('link', { name: 'Stare sistem: indisponibil' })
    expect(downLink.querySelector('.sr-only')).toBeNull()
    down.unmount()

    vi.stubGlobal('fetch', statusFeed('something-new'))
    const queryClient = createTestQueryClient()
    render(<AppFooter />, { queryClient })
    // Wait for the read to settle: before it, the dot is grey whatever the feed says.
    await vi.waitFor(() => expect(queryClient.getQueryState(['system-status'])?.status).toBe('success'))
    const unknown = screen.getByRole('link', { name: 'Stare sistem' })
    expect(unknown.querySelector('[data-system-state]')).toHaveAttribute('data-system-state', 'unknown')
  })

  it('offers the Sentry feedback dialog only with consent', async () => {
    const { AppFooter } = await import('./AppFooter')
    const { unmount } = render(<AppFooter />)
    expect(screen.queryByRole('button', { name: 'Trimite feedback' })).not.toBeInTheDocument()
    unmount()

    state.sentryConsent = true
    render(<AppFooter />)
    screen.getByRole('button', { name: 'Trimite feedback' }).click()
    expect(openSentryFeedback).toHaveBeenCalledTimes(1)
  })

  it('offers no feedback dialog when the client has disabled Sentry feedback', async () => {
    state.sentryFeedbackEnabled = false
    state.sentryConsent = true
    try {
      const { AppFooter } = await import('./AppFooter')
      render(<AppFooter />)
      expect(screen.queryByRole('button', { name: 'Trimite feedback' })).not.toBeInTheDocument()
    } finally {
      state.sentryFeedbackEnabled = true
    }
  })

  it('server-renders the scene as decoration and the links as content', async () => {
    const { AppFooter } = await import('./AppFooter')
    const html = renderToStaticMarkup(
      <QueryClientProvider client={createTestQueryClient()}>
        <AppFooter />
      </QueryClientProvider>,
    )

    expect(html).toContain('href="/privacy"')
    // The server does not read the status feed: the dot starts unknown.
    expect(html).toContain('data-system-state="unknown"')
    expect(html).toContain(`© ${copyrightYears(new Date().getUTCFullYear())} Transparenta.eu`)
    expect(html).toMatch(/class="tpz-scene" aria-hidden="true"/)
    // The artwork is gated behind the observer; only the no-script copy ships
    // the image URLs unconditionally.
    expect(html).toContain('<noscript>')
    expect(html).not.toContain('MUST_NOT_SHIP')
  })

  it('carries the disclaimer under the copyright, in Romanian and in English (owner, 5 Dec 2026)', async () => {
    const { AppFooter } = await import('./AppFooter')
    render(<AppFooter />)

    const disclaimer = screen.getByText(DISCLAIMER_RO)
    expect(disclaimer.closest('[data-testid="footer-legal-row"]')).toHaveTextContent(/^© 2025(–\d{4})? Transparenta\.eu/)
    expect(catalogTranslation('ro', DISCLAIMER_RO)).toBe(DISCLAIMER_RO)
    expect(catalogTranslation('en', DISCLAIMER_RO)).toBe(DISCLAIMER_EN)
  })
})

const DISCLAIMER_RO =
  'Informațiile afișate pe transparenta.eu au scop informativ și nu pot fi folosite ca documente oficiale. Transparenta.eu nu își asumă răspunderea, implicită sau expresă, pentru informațiile accesate prin intermediul site-ului.'
const DISCLAIMER_EN =
  'The information shown on transparenta.eu is for information purposes only and cannot be used as official documents. Transparenta.eu assumes no liability, express or implied, for information accessed through the site.'

/** The msgstr a catalog holds for a msgid (both on one line, as the extractor writes short entries). */
function catalogTranslation(locale: 'ro' | 'en', msgid: string): string | undefined {
  const catalog = readFileSync(`src/locales/${locale}/messages.po`, 'utf8')
  const entry = catalog.split('\n\n').find((block) => block.includes(`msgid "${msgid}"`))
  return entry?.match(/^msgstr "(.*)"$/m)?.[1]
}
