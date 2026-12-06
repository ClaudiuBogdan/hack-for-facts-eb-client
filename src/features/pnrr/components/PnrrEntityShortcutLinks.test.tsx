import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen } from '@/test/test-utils'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: _search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: { readonly cui?: string }; readonly search?: unknown }) => (
    <a href={params?.cui ? to.replace('$cui', params.cui) : to} {...props}>{children}</a>
  ),
}))

const kind = vi.hoisted(() => ({ fetch: vi.fn() }))
vi.mock('../api/pnrr-entity-kind', () => ({ fetchPnrrEntityKind: kind.fetch }))

const { PnrrEntityShortcutLinks } = await import('./PnrrEntityShortcutLinks')

const renderLinks = (cui = '1590082') => render(<PnrrEntityShortcutLinks cui={cui} />, { queryClient: createTestQueryClient() })

describe('PnrrEntityShortcutLinks', () => {
  it('links a company to its profile and the contracts it won, on our platform, in the same tab', async () => {
    kind.fetch.mockResolvedValue('company')
    renderLinks()
    expect(await screen.findByRole('link', { name: /Company profile/ })).toHaveAttribute('href', '/companies/1590082')
    expect(screen.getByRole('link', { name: /Contracts won/ })).toHaveAttribute('href', '/procurement/suppliers/1590082')
    expect(screen.getByRole('link', { name: /View PNRR profile/ })).toHaveAttribute('href', '/pnrr/organizatii/1590082')
    for (const link of screen.getAllByRole('link')) {
      expect(link).not.toHaveAttribute('target')
      expect(link.getAttribute('href')).toMatch(/^\//)
    }
  })

  it('links a public institution to its budget and its procurement', async () => {
    kind.fetch.mockResolvedValue('public_entity')
    renderLinks('4270740')
    expect(await screen.findByRole('link', { name: /Institution budget/ })).toHaveAttribute('href', '/entities/4270740')
    expect(screen.getByRole('link', { name: /Public procurement/ })).toHaveAttribute('href', '/procurement/institutions/4270740')
  })

  it('keeps only the PNRR profile when the kind is unknown or cannot be read', async () => {
    kind.fetch.mockRejectedValue(new Error('down'))
    renderLinks()
    await vi.waitFor(() => expect(screen.queryByTestId('pnrr-entity-links-pending')).not.toBeInTheDocument())
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/pnrr/organizatii/1590082'])
  })

  it('names no outside platform', async () => {
    kind.fetch.mockResolvedValue('company')
    renderLinks()
    await screen.findByRole('link', { name: /Company profile/ })
    expect(document.body.textContent).not.toMatch(/sicap|demoanaf|transparenta\.eu/i)
    for (const link of screen.getAllByRole('link')) expect(link.getAttribute('href')).not.toMatch(/^https?:/)
  })
})
