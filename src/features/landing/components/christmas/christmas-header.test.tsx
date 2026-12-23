import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, waitFor } from '@/test/test-utils'
import { LandingPage } from '../landing-page'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params: _params, search: _search, preload: _preload, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: unknown; readonly search?: unknown; readonly preload?: unknown }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useMatches: ({ select }: { select: (matches: readonly unknown[]) => boolean }) => select([{ context: { locale: 'ro' }, search: {} }]),
  useSearch: (options?: { readonly select?: (search: Record<string, unknown>) => unknown }) => (options?.select ? options.select({}) : {}),
}))
vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({ searchEntitiesLive: vi.fn() }))

const startChristmasMotion = vi.hoisted(() => vi.fn(() => vi.fn()))
vi.mock('./christmas-motion', () => ({ startChristmasMotion }))

function serverHtml(christmas: boolean): HTMLElement {
  const node = document.createElement('div')
  node.innerHTML = renderToStaticMarkup(
    <QueryClientProvider client={createTestQueryClient()}>
      <LandingPage christmas={christmas} />
    </QueryClientProvider>,
  )
  return node
}

const artIn = (node: HTMLElement) => Array.from(node.querySelectorAll('img')).filter((image) => image.getAttribute('src')?.includes('christmas-'))

/** The motion's effect reads this preference; everything else in jsdom answers no. */
function preferReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('prefers-reduced-motion'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  startChristmasMotion.mockClear()
})

describe('the Christmas header', () => {
  it('is not in the page out of season', () => {
    const node = serverHtml(false)
    expect(artIn(node)).toHaveLength(0)
    expect(node.querySelector('.xmas-hero, [data-christmas-snow], [data-christmas-scarf]')).toBeNull()
  })

  it('changes nothing a reader or a crawler reads', () => {
    const words = (node: HTMLElement) => {
      node.querySelectorAll('style').forEach((style) => style.remove())
      return node.textContent
    }
    const links = (node: HTMLElement) => Array.from(node.querySelectorAll('a'), (link) => link.getAttribute('href'))
    const plain = serverHtml(false)
    const dressed = serverHtml(true)
    expect(links(dressed)).toEqual(links(plain))
    expect(words(dressed)).toBe(words(plain))
  })

  it('lets every picture wait for the page, and hides all of them from a screen reader', () => {
    const art = artIn(serverHtml(true))
    expect(art.length).toBeGreaterThan(10)
    for (const image of art) {
      expect(image.getAttribute('loading')).toBe('lazy')
      expect(image.getAttribute('alt')).toBe('')
      expect(image.closest('[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('shows nothing before its pictures are there: every one belongs to a group that arrives whole', () => {
    for (const image of artIn(serverHtml(true))) expect(image.closest('[data-xmas]')).not.toBeNull()
  })

  it('takes no click: whatever is laid over the page lets the pointer through', () => {
    const node = serverHtml(true)
    for (const layer of [node.querySelector('[data-christmas-snow]'), node.querySelector('[data-christmas-scarf]'), node.querySelector('.xmas-elves')]) {
      expect(layer?.closest('.pointer-events-none')).not.toBeNull()
    }
  })

  it('starts the snow and the scarf, and stops them with the page', async () => {
    preferReducedMotion(false)
    const stop = vi.fn()
    startChristmasMotion.mockReturnValueOnce(stop)
    const { unmount } = render(<LandingPage christmas />)
    await waitFor(() => expect(startChristmasMotion).toHaveBeenCalledTimes(1), { timeout: 4000 })
    unmount()
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it('stays still for a reader who asked for less motion', async () => {
    preferReducedMotion(true)
    render(<LandingPage christmas />)
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(startChristmasMotion).not.toHaveBeenCalled()
  })
})
