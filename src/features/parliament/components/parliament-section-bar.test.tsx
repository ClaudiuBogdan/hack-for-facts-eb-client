import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ pathname: '/parlament/voturi', search: { lang: 'en', chamber: 'senat', page: 3 } as Record<string, unknown> }))

vi.mock('@tanstack/react-router', () => ({
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) => select({ location: { pathname: state.pathname } }),
  Link: ({ to, search, children, activeOptions: _activeOptions, ...rest }: { to: string; search?: (previous: Record<string, unknown>) => Record<string, unknown>; children: ReactNode; activeOptions?: unknown }) => {
    const next = typeof search === 'function' ? search(state.search) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return (
      <a href={query ? `${to}?${query}` : to} {...rest}>
        {children}
      </a>
    )
  },
}))

import { ParliamentSectionBar } from './parliament-section-bar'

describe('ParliamentSectionBar', () => {
  beforeAll(() => {
    // jsdom lays nothing out and has no element scrolling; the bar scrolls its own row to the current entry.
    Element.prototype.scrollTo = vi.fn()
  })

  beforeEach(() => {
    state.pathname = '/parlament/voturi'
    state.search = { lang: 'en', chamber: 'senat', page: 3 }
  })

  it('names itself and lists the main page and the six lists in order, Parlamentari for the members', () => {
    render(<ParliamentSectionBar />)
    const nav = screen.getByRole('navigation', { name: 'Secțiunile Parlamentului' })
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Prezentare', 'Voturi', 'Stenograme', 'Proiecte', 'Parlamentari', 'Comisii', 'Ordinea de zi'])
    expect(within(nav).getByRole('link', { name: 'Parlamentari' })).toHaveAttribute('href', '/parlament/grupuri?lang=en')
  })

  it('marks the current list, by its path, whatever its filters', () => {
    state.pathname = '/parlament/grupuri/'
    render(<ParliamentSectionBar />)
    const current = screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual(['Parlamentari'])
  })

  it('marks Prezentare on the main page only', () => {
    state.pathname = '/parlament'
    render(<ParliamentSectionBar />)
    expect(screen.getByRole('link', { name: 'Prezentare' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Voturi' })).not.toHaveAttribute('aria-current')
  })

  it('keeps the language and leaves the list’s own filters behind', () => {
    render(<ParliamentSectionBar />)
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).toMatch(/^\/parlament(\/[a-z]+)?\?lang=en$/u)
    }
  })

  it('carries nothing when the address has no language', () => {
    state.search = { q: 'buget' }
    render(<ParliamentSectionBar />)
    expect(screen.getByRole('link', { name: 'Comisii' })).toHaveAttribute('href', '/parlament/comisii')
  })
})
