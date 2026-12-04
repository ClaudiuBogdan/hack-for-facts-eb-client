import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AuthorityPortfolioPending } from './authority-pending'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

describe('AuthorityPortfolioPending', () => {
  it('pends with the page’s pinned bar, naming the band every authority has', () => {
    render(<AuthorityPortfolioPending />)
    expect(screen.getByText('Întreprinderile')).toBeInTheDocument()
  })

  it('keeps the figures’ room, so they don’t push the page down when they arrive', () => {
    const { container } = render(<AuthorityPortfolioPending />)
    expect(container.querySelector('[data-pending-figures]')?.children).toHaveLength(4)
  })

  it('says the way back as the loaded head does', () => {
    render(<AuthorityPortfolioPending />)
    expect(screen.getByRole('navigation', { name: 'Unde se află' })).toContainElement(screen.getByRole('link', { name: 'Întreprinderi publice' }))
  })
})
