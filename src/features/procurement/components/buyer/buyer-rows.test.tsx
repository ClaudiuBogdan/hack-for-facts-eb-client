import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buyerProfile } from '../../lib/buyer.fixture'
import { yearPeriod } from '../../lib/profile-period.fixture'
import { SupplierRankRows } from './buyer-rows'

vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: 'ro' } }]),
  Link: ({ children, to, search }: { readonly children: ReactNode; readonly to: string; readonly search?: unknown }) => (
    <a href={to} data-search={JSON.stringify(search ?? {})}>
      {children}
    </a>
  ),
}))

describe('SupplierRankRows', () => {
  it.each([
    [2017, '{}'],
    [2018, '{"year":2018}'],
  ])('opens a winner’s supplier page on the period’s year (%i) only when that page has it', (year, search) => {
    const ranking = { rankedBy: 'count' as const, rows: [{ cui: '16634489', displayKind: 'company', displayName: 'Construct Test SRL', count: 3, value: null, share: 1 }] }
    render(<SupplierRankRows profile={buyerProfile({ period: yearPeriod(year) })} ranking={ranking as never} grain="contract" />)
    expect(screen.getByRole('link', { name: 'Construct Test SRL' })).toHaveAttribute('data-search', search)
  })
})
