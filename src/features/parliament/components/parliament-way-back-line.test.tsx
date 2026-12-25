import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ search: { lang: 'en', alegere: 'pentru', page: 3 } as Record<string, unknown> }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    activeOptions,
    ...rest
  }: {
    to: string
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
    children: ReactNode
    activeOptions?: { exact?: boolean }
  }) => {
    const next = typeof search === 'function' ? search(state.search) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return (
      <a href={query ? `${to}?${query}` : to} data-exact={activeOptions?.exact === true ? 'true' : undefined} {...rest}>
        {children}
      </a>
    )
  },
}))

import { ParliamentWayBackLine } from './parliament-way-back-line'

describe('ParliamentWayBackLine', () => {
  beforeEach(() => {
    state.search = { lang: 'en', alegere: 'pentru', page: 3 }
  })

  it('reads „Acasă / Parlament / Voturi / <the record>", the record being the page', () => {
    render(<ParliamentWayBackLine section="voturi" record="Vot din 7 decembrie 2026" />)
    const nav = screen.getByRole('navigation', { name: 'Ești aici' })
    expect(nav.textContent).toBe('Acasă/Parlament/Voturi/Vot din 7 decembrie 2026')
    expect(screen.getByText('Vot din 7 decembrie 2026')).toHaveAttribute('aria-current', 'page')
  })

  it('names the members list Parlamentari and the bills list Proiecte', () => {
    const { unmount } = render(<ParliamentWayBackLine section="grupuri" record="Ana Pop" />)
    expect(screen.getByRole('link', { name: 'Parlamentari' })).toHaveAttribute('href', '/parlament/grupuri?lang=en')
    unmount()
    render(<ParliamentWayBackLine section="proiecte" record="PL-x 1/2026" />)
    expect(screen.getByRole('link', { name: 'Proiecte' })).toHaveAttribute('href', '/parlament/proiecte?lang=en')
  })

  it('keeps the language and nothing of the record’s own address', () => {
    render(<ParliamentWayBackLine section="voturi" record="Vot din 7 decembrie 2026" />)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/?lang=en', '/parlament?lang=en', '/parlament/voturi?lang=en'])
  })

  it('never lets the router mark a way-back link current: each is active on its own path only', () => {
    // By default `/parlament` is active on every page under it, and the router would add aria-current="page".
    render(<ParliamentWayBackLine section="voturi" record="Vot din 7 decembrie 2026" />)
    for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('data-exact', 'true')
  })

  it('takes a link as the record on one of its tabs, then marks no current item', () => {
    render(<ParliamentWayBackLine section="grupuri" record={<a href="/parlament/membri/x">Ana Pop</a>} recordIsPage={false} />)
    expect(screen.getByRole('link', { name: 'Ana Pop' })).not.toHaveAttribute('aria-current')
    expect(document.querySelector('[aria-current="page"]')).toBeNull()
  })

  it('ends in a placeholder while the record loads', () => {
    render(<ParliamentWayBackLine section="voturi" recordLoading />)
    expect(screen.getByText('Se încarcă')).toHaveClass('sr-only')
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })

  it('ends at the list on a page with no record (a failed read)', () => {
    render(<ParliamentWayBackLine section="proiecte" />)
    expect(screen.getByRole('navigation', { name: 'Ești aici' }).textContent).toBe('Acasă/Parlament/Proiecte')
  })
})
