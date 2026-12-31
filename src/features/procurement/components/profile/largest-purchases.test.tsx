import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecentRecord } from '../../lib/home-model'
import { LargestPurchases } from './largest-purchases'

const address = vi.hoisted(() => ({ locale: 'ro' }))
vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: address.locale } }]),
  Link: ({ children, to, params, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params: Record<string, string>; readonly search?: unknown }) => (
    <a href={to.replace('$id', params.id ?? '')} data-search={JSON.stringify(search ?? {})} {...props}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const purchase = (over: Partial<RecentRecord> = {}): RecentRecord => ({
  id: 'd1',
  grain: 'direct',
  date: '2025-12-04',
  title: '45112711-2 - Lucrări de amenajare parc (Rev.2)',
  cpvCode: null,
  buyer: { cui: '4364446', name: 'Orașul Otopeni' },
  winners: [{ cui: '30153499', name: 'Upper Level SRL' }],
  value: 899_000,
  ...over,
})

/** One list for both pages: the page's own side is never named, the other always is, by its name or as what it is. */
describe('LargestPurchases', () => {
  beforeEach(() => {
    address.locale = 'ro'
  })
  const row = () => within(screen.getByRole('list')).getByRole('link')

  it('names the supplier on an institution’s page and the institution on a firm’s, the whole row a link', () => {
    const page = render(<LargestPurchases side="institution" records={[purchase()]} />)
    expect(row()).toHaveAttribute('href', '/procurement/direct-acquisitions/d1')
    expect(row()).toHaveTextContent(/^Lucrări de amenajare parcUpper Level SRL899\.000\slei4 dec\.$/u)
    page.unmount()
    render(<LargestPurchases side="firm" records={[purchase()]} />)
    expect(row()).toHaveTextContent(/^Lucrări de amenajare parcCumpărător: Orașul Otopeni899\.000\slei4 dec\.$/u)
  })

  it('says a supplier the API does not name as what it is, and a purchase with no title as that', () => {
    render(<LargestPurchases side="institution" records={[purchase({ title: null, date: null, winners: [{ cui: null, name: '', withheld: true }] })]} />)
    expect(row()).toHaveTextContent(/^Fără titlu publicatPersoană fizică899\.000\slei$/u)
  })

  it('says the day with its year when asked, and keeps the reader’s language', () => {
    address.locale = 'en'
    render(<LargestPurchases side="firm" records={[purchase()]} withYear />)
    expect(row()).toHaveTextContent('4 dec. 2025')
    expect(row()).toHaveAttribute('data-search', '{"lang":"en"}')
  })
})
