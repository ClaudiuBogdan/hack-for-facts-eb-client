import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'

const linkSearch = vi.hoisted(() => ({ fn: undefined as undefined | ((previous: Record<string, unknown>) => unknown) }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly search?: (previous: Record<string, unknown>) => unknown }) => {
    linkSearch.fn = search
    return <a href={to} {...props}>{children}</a>
  },
}))

describe('PnrrWayHome', () => {
  it('opens the header with the way home, like the other main pages: „Acasă / PNRR"', async () => {
    const { PnrrWayHome } = await import('./PnrrWayHome')
    render(<PnrrWayHome />)

    const trail = screen.getByRole('navigation')
    expect(trail).toHaveTextContent('Home/PNRR')
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(screen.getByText('PNRR')).toHaveAttribute('aria-current', 'page')
  })

  it('keeps only the language on the way home: the PNRR filters mean nothing on the landing', async () => {
    const { PnrrWayHome } = await import('./PnrrWayHome')
    render(<PnrrWayHome />)

    expect(linkSearch.fn?.({ lang: 'en', view: 'projects', county: 'SB' })).toEqual({ lang: 'en' })
    expect(linkSearch.fn?.({ view: 'projects' })).toEqual({})
  })
})
