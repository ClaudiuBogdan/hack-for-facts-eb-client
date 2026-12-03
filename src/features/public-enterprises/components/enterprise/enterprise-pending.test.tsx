import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PublicEnterprisePending } from './enterprise-pending'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

describe('PublicEnterprisePending', () => {
  it('pends with the page’s bar, its bands named as they will be, Control included (nearly every enterprise has an authority)', () => {
    render(<PublicEnterprisePending />)
    for (const label of ['Afacerea', 'Bani publici', 'Achiziții', 'Conducere', 'Control', 'Surse']) expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('says the way back in plain text', () => {
    render(<PublicEnterprisePending />)
    expect(screen.getByRole('link', { name: 'Întreprinderi publice' }).closest('.uppercase')).toBeNull()
  })
})
