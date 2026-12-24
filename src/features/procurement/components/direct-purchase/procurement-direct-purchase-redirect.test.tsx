import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { NO_NAMES } from '../../lib/direct-purchase-model'
import { procurementDirectPurchaseKeys } from '../../lib/direct-purchase-keys'
import { mapReleasePurchase } from '../../lib/direct-purchase-release'
import { RELEASE_CASES, RELEASE_ID } from '../../lib/direct-purchase-release.fixture'
import { ProcurementDirectPurchasePage } from './procurement-direct-purchase-page'

/**
 * A legacy link in the browser: the purchase's read followed it to the
 * release's purchase, so the page replaces the URL with the release's id,
 * keeps the purchase under that id only, and drops it from the legacy key.
 */

const navigate = vi.fn((_options: unknown) => Promise.resolve())
/** The language of the page's address: Romanian unless a test says otherwise. */
const address = vi.hoisted(() => ({ locale: 'ro' }))
beforeEach(() => {
  address.locale = 'ro'
  navigate.mockClear()
})
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { readonly children: ReactNode }) => <a>{children}</a>,
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
  useNavigate: () => navigate,
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: address.locale } }]),
}))
vi.mock('../../api/procurement-direct-purchase-api', () => ({
  fetchDirectPurchase: vi.fn(() => new Promise(() => undefined)),
  fetchDirectPurchaseContext: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('../../api/procurement-supplier-own-page', () => ({ fetchSupplierOwnPage: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('../../api/procurement-da-release-api', () => ({ fetchPurchaseForPage: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

describe('a legacy link that leads to the release', () => {
  it('replaces the URL with the release id, and keeps the purchase under neither id (D6: the release page reads its own)', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
    const purchase = mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES)
    const legacyId = '10120196'
    client.setQueryData(procurementDirectPurchaseKeys.purchase(legacyId), purchase)
    render(
      <QueryClientProvider client={client}>
        <ProcurementDirectPurchasePage id={legacyId} initialData={{ id: legacyId, purchase, context: null }} />
      </QueryClientProvider>,
    )
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/procurement/direct-acquisitions/$id', params: { id: RELEASE_ID }, replace: true }))
    // No entry written for the release id: it would be kept with the default lifetime, past the page (D6, root 19 November 2026).
    expect(client.getQueryData(procurementDirectPurchaseKeys.purchase(RELEASE_ID))).toBeUndefined()
    await waitFor(() => expect(client.getQueryData(procurementDirectPurchaseKeys.purchase(legacyId))).toBeUndefined())
  })

  it('replaces it in English on an English page, once however often the page renders', async () => {
    address.locale = 'en'
    const client = createTestQueryClient()
    const purchase = mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES)
    // A legacy lookup can return a release id. The hook rejects mismatched SSR seeds.
    client.setQueryData(procurementDirectPurchaseKeys.purchase('10120196'), purchase)
    const page = () => (
      <QueryClientProvider client={client}>
        <ProcurementDirectPurchasePage id="10120196" />
      </QueryClientProvider>
    )
    const { rerender } = render(page())
    rerender(page())
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith({ to: '/procurement/direct-acquisitions/$id', params: { id: RELEASE_ID }, search: { lang: 'en' }, replace: true })
  })

  it('a legacy purchase stays where it is', async () => {
    const client = createTestQueryClient()
    const purchase = { ...mapReleasePurchase(RELEASE_CASES.countedAsReported(), NO_NAMES), id: '10120196', money: null }
    render(
      <QueryClientProvider client={client}>
        <ProcurementDirectPurchasePage id="10120196" initialData={{ id: '10120196', purchase, context: null }} />
      </QueryClientProvider>,
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(navigate).not.toHaveBeenCalled()
  })
})
