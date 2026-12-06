import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search }: { readonly children: ReactNode; readonly to: string; readonly params: { readonly cui: string }; readonly search?: (previous: Record<string, unknown>) => Record<string, unknown> }) => {
    const query = search ? new URLSearchParams(Object.entries(search({ lang: 'en' })).map(([key, value]) => [key, String(value)])).toString() : ''
    const path = to.replace('$cui', params.cui)
    return <a href={query ? `${path}?${query}` : path}>{children}</a>
  },
}))

const { UatPopover } = await import('./uat-info')

const info = { siruta: '54975', name: 'Cluj-Napoca', kind: 'municipiu' as const, county: 'Cluj', measureTitle: 'Cheltuieli', measureValue: '2,35 mld. lei', income: 2.66e9, expenses: 2.35e9, cui: '4305857' }

/** A map's figures are for its year: the primărie's page opens on that year, not on the site's default (6 Dec 2026). */
describe('the map popover’s link to the primărie', () => {
  it('opens the primărie’s page on the map’s year', () => {
    render(<UatPopover info={info} locale="ro" year="2025" at={{ x: 10, y: 10 }} onClose={() => {}} />)
    expect(screen.getByRole('link', { name: /Deschide pagina primăriei/ })).toHaveAttribute('href', '/entities/4305857?lang=en&year=2025')
  })
})
