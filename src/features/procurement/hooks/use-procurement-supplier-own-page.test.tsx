import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { fetchSupplierOwnPage } from '../api/procurement-supplier-own-page'
import { directPurchase } from '../lib/direct-purchase.fixture'
import { procurementDirectPurchaseKeys } from '../lib/direct-purchase-keys'
import type { DirectPurchase, DpParty } from '../lib/direct-purchase-model'
import { useProcurementSupplierOwnPage } from './use-procurement-direct-purchase'

vi.mock('../api/procurement-supplier-own-page', () => ({ fetchSupplierOwnPage: vi.fn() }))

const withSupplier = (over: Partial<DpParty>): DirectPurchase => ({ ...directPurchase(), supplier: { ...directPurchase().supplier, ...over } })

function read(purchase: DirectPurchase) {
  const client = createTestQueryClient()
  const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const view = renderHook(({ shown }) => useProcurementSupplierOwnPage(shown), { wrapper, initialProps: { shown: purchase } })
  return { ...view, stateOf: () => client.getQueryState(procurementDirectPurchaseKeys.supplierOwnPage(purchase.id)) }
}

describe('useProcurementSupplierOwnPage', () => {
  beforeEach(() => {
    vi.mocked(fetchSupplierOwnPage).mockReset()
  })

  it('looks a named supplier up by its code, and says nothing until the answer', async () => {
    vi.mocked(fetchSupplierOwnPage).mockResolvedValue('institution')
    const { result } = read(withSupplier({ cui: '14837428' }))
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current).toBe('institution'))
    expect(fetchSupplierOwnPage).toHaveBeenCalledExactlyOnceWith('14837428', expect.any(AbortSignal))
  })

  it('says nothing when the read failed', async () => {
    vi.mocked(fetchSupplierOwnPage).mockRejectedValue(new Error('down'))
    const { result, stateOf } = read(withSupplier({ cui: '14837428' }))
    await waitFor(() => expect(stateOf()?.status).toBe('error'))
    expect(result.current).toBeUndefined()
  })

  it.each([
    ['said as plain text', { cui: '30111222', unlinked: true }],
    ['withheld, even with a code left on the record', { cui: '30111222', name: '', withheld: 'natural-person' as const }],
  ])('sends nothing for a supplier %s', (_case, supplier) => {
    const { result, stateOf } = read(withSupplier(supplier))
    expect(result.current).toBeUndefined()
    expect(stateOf()?.fetchStatus).toBe('idle')
    expect(fetchSupplierOwnPage).not.toHaveBeenCalled()
  })

  it('drops its answer for a supplier no longer linked', async () => {
    vi.mocked(fetchSupplierOwnPage).mockResolvedValue('company')
    const { result, rerender } = read(withSupplier({ cui: '14837428' }))
    await waitFor(() => expect(result.current).toBe('company'))
    rerender({ shown: withSupplier({ cui: '14837428', unlinked: true }) })
    expect(result.current).toBeUndefined()
  })
})
