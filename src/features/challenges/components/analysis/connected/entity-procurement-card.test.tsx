import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buyerProfile } from '@/features/procurement/lib/buyer.fixture'
import { ProcurementCard } from './entity-procurement-card'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: _search, preload: _preload, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown; readonly preload?: unknown }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return <a href={href} {...props}>{children}</a>
  },
}))

describe('ProcurementCard', () => {
  it('names the year, the direct purchases, the contracts and the suppliers, and opens the procurement view', () => {
    const onOpen = vi.fn()
    render(<ProcurementCard profile={buyerProfile()} onOpen={onOpen} />)
    const card = screen.getByTestId('entity-card-procurement')
    expect(within(card).getByRole('heading', { name: 'Achiziții publice' })).toBeInTheDocument()
    expect(card).toHaveTextContent('2025')
    expect(card).toHaveTextContent(/36[.,]4 mil\. lei/)
    expect(card).toHaveTextContent('293 de achiziții directe')
    expect(card).toHaveTextContent(/contracte atribuite/)
    expect(card).toHaveTextContent(/72.*furnizori/s)
    fireEvent.click(within(card).getByRole('button', { name: /Vezi achizițiile/ }))
    expect(onOpen).toHaveBeenCalled()
  })

  it('lists the first three direct-purchase suppliers (owner, variant B)', () => {
    render(<ProcurementCard profile={buyerProfile()} onOpen={vi.fn()} />)
    const list = screen.getByTestId('procurement-card-suppliers')
    expect(list).toHaveTextContent('Upper Level SRL')
    expect(list).toHaveTextContent('East Point Energy S.R.L.')
    expect(list).toHaveTextContent('Costalex Construct SRL')
    expect(list).not.toHaveTextContent('Inndesign Mobilier SRL')
  })

  it('shows no supplier list when the ranking is not served', () => {
    render(<ProcurementCard profile={buyerProfile({ directSuppliers: null })} onOpen={vi.fn()} />)
    expect(screen.queryByTestId('procurement-card-suppliers')).not.toBeInTheDocument()
    expect(screen.getByTestId('entity-card-procurement')).toHaveTextContent('293 de achiziții directe')
  })
})
