import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { SantaPage } from './santa-page'

const navigate = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _search, preload: _preload, ...props }: { readonly children: ReactNode; readonly to: string; readonly search?: unknown; readonly preload?: unknown }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigate,
  useMatches: ({ select }: { select: (matches: readonly unknown[]) => boolean }) => select([{ context: { locale: 'ro' }, search: {} }]),
  useSearch: (options?: { readonly select?: (search: Record<string, unknown>) => unknown }) => (options?.select ? options.select({}) : {}),
}))
const stopMotion = vi.hoisted(() => vi.fn())
const startChristmasMotion = vi.hoisted(() => vi.fn(() => stopMotion))
vi.mock('./christmas/christmas-motion', () => ({ startChristmasMotion }))

/** The snow reads this preference; everything else in jsdom answers no. */
function preferReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('prefers-reduced-motion'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  for (const mock of [navigate, startChristmasMotion, stopMotion]) mock.mockClear()
})

function serverPage() {
  const node = document.createElement('div')
  node.innerHTML = renderToStaticMarkup(<SantaPage />)
  return node
}

describe('the Moș Crăciun page', () => {
  it('says it is invented beside the name and again at its end', () => {
    const bands = serverPage().querySelectorAll('section')
    const hero = bands[0]
    const last = bands[bands.length - 1]
    expect(hero.querySelector('h1')).not.toBeNull()
    expect(hero).toHaveTextContent('Pagină inventată, de Crăciun.')
    expect(last).toHaveTextContent('Firma asta e inventată.')
    expect(last).toHaveTextContent('pe această pagină nu există')
  })

  // The test setup reads in English, so its numbers do too.
  it('serves every figure in the HTML, hiding nothing', () => {
    const page = serverPage()
    for (const words of ['2,412', '25,122,025', '+24.12%', '24,120,000', 'Iepurașul s-a retras.', '3/HO/2025', '2020: -7.3 milioane de lei']) expect(page).toHaveTextContent(words)
    expect(page.querySelector('[data-reveal="pending"]')).toBeNull()
  })

  it('leads from each figure to its band, and from each band to the real data', () => {
    const page = serverPage()
    const links = Array.from(page.querySelectorAll('a'), (link) => link.getAttribute('href') ?? '')
    const inside = links.filter((href) => href.startsWith('#'))
    expect(inside).toHaveLength(4)
    for (const href of inside) expect(page.querySelector(href)).not.toBeNull()
    expect(links).toEqual(expect.arrayContaining(['/companies', '/procurement', '/justice']))
  })

  it('hands what was typed to the real search', () => {
    render(<SantaPage />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '  Primăria Cluj  ' } })
    fireEvent.submit(screen.getByRole('search'))
    expect(navigate).toHaveBeenCalledWith({ to: '/', search: { q: 'Primăria Cluj' } })
  })
  it('lets every picture of the scenery wait for the page, in a group that arrives whole', () => {
    const art = Array.from(serverPage().querySelectorAll('.xmas-scene img'))
    expect(art.length).toBeGreaterThan(5)
    for (const image of art) {
      expect(image.getAttribute('loading')).toBe('lazy')
      expect(image.closest('[data-xmas]')).not.toBeNull()
      expect(image.closest('[aria-hidden="true"]')).not.toBeNull()
    }
  })

  it('starts the snow of its two bands, and stops it with the page', async () => {
    preferReducedMotion(false)
    const { unmount } = render(<SantaPage />)
    await waitFor(() => expect(startChristmasMotion).toHaveBeenCalledTimes(2), { timeout: 4000 })
    unmount()
    expect(stopMotion).toHaveBeenCalledTimes(2)
  })

  it('stays still for a reader who asked for less motion', async () => {
    preferReducedMotion(true)
    render(<SantaPage />)
    await new Promise((resolve) => setTimeout(resolve, 900))
    expect(startChristmasMotion).not.toHaveBeenCalled()
  })
})
