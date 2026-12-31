import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buyerProfile } from '@/features/procurement/lib/buyer.fixture'
import { ProcurementCard } from './entity-procurement-card'

vi.mock('@tanstack/react-router', () => ({
  useMatches: () => false,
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

  it('never calls purchases with no published value „none”: the figure is left out, as in the procurement view', () => {
    render(<ProcurementCard profile={buyerProfile({ direct: { count: 3, valued: 0, value: null, suppliers: 2 } })} onOpen={vi.fn()} />)
    const card = screen.getByTestId('entity-card-procurement')
    expect(card).not.toHaveTextContent(/niciuna/)
    expect(within(card).queryByText('achiziții directe', { selector: 'dt' })).not.toBeInTheDocument()
  })

  it('says a year before 2018 has no published direct purchases, never that there were none', () => {
    render(<ProcurementCard profile={buyerProfile({ directPublished: false, direct: { count: null, valued: null, value: null, suppliers: null }, directSuppliers: null })} onOpen={vi.fn()} />)
    const card = screen.getByTestId('entity-card-procurement')
    expect(card).not.toHaveTextContent(/niciuna/)
    expect(card).toHaveTextContent(/publicate din 2018/)
  })

  it('names the framework agreements beside the contracts awarded', () => {
    render(<ProcurementCard profile={buyerProfile({ frameworks: 2 })} onOpen={vi.fn()} />)
    expect(screen.getByTestId('entity-card-procurement')).toHaveTextContent(/plus 2 acorduri-cadru/)
  })

  it('says a confirmed zero as „0” and names a framework-only year’s agreements', () => {
    const zero = { count: 0, valued: 0, value: 0, suppliers: 0 }
    render(<ProcurementCard profile={buyerProfile({ direct: zero, awards: zero, frameworks: 2, directSuppliers: null })} onOpen={vi.fn()} />)
    const card = screen.getByTestId('entity-card-procurement')
    expect(card).toHaveTextContent(/achiziții directe0niciuna în 2025/)
    expect(card).toHaveTextContent(/contracte atribuite02 acorduri-cadru/)
  })

  it('shows no supplier list when the ranking is not served', () => {
    render(<ProcurementCard profile={buyerProfile({ directSuppliers: null })} onOpen={vi.fn()} />)
    expect(screen.queryByTestId('procurement-card-suppliers')).not.toBeInTheDocument()
    expect(screen.getByTestId('entity-card-procurement')).toHaveTextContent('293 de achiziții directe')
  })
})
