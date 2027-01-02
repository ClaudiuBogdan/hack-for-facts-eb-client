import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { directPurchase, dpContext } from '../../lib/direct-purchase.fixture'
import { rawReleaseDetail, SERVED_TEXT } from '../../lib/direct-purchase-release.fixture'
import { mapReleasePurchase } from '../../lib/direct-purchase-release'
import { NO_NAMES, type DirectPurchase, type DpContext } from '../../lib/direct-purchase-model'
import { procurementDirectPurchaseKeys } from '../../lib/direct-purchase-keys'
import { ProcurementDirectPurchasePage } from './procurement-direct-purchase-page'

/**
 * When the page asks for what stands around a purchase: near its band, once; with the page for an offer whose redo the
 * head would name; never for a purchase with nothing to read.
 */

vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: 'ro' } }]),
  Link: ({
    children,
    to,
    params,
    search: _search,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params?: Record<string, string>
    readonly search?: unknown
  }) => (
    <a href={Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to)} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
  useNavigate: () => () => Promise.resolve(),
}))

const reads = vi.hoisted(() => ({ context: vi.fn() }))
vi.mock('../../api/procurement-direct-purchase-api', () => ({
  fetchDirectPurchase: vi.fn(() => new Promise(() => undefined)),
  fetchDirectPurchaseContext: reads.context,
}))
vi.mock('../../api/procurement-supplier-own-page', () => ({ fetchSupplierOwnPage: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/** The reader: `come()` brings the watched place within the margin, as the browser would say. */
const reader = vi.hoisted(() => ({ come: () => undefined as void, margin: '' }))
vi.mock('react-intersection-observer', async () => {
  const { useState } = await import('react')
  return {
    useInView: ({ rootMargin }: { readonly rootMargin: string }) => {
      const [place, setPlace] = useState<Element | null>(null)
      const [inView, setInView] = useState(false)
      reader.margin = rootMargin
      reader.come = () => setInView(true)
      // As the library: with no element left to watch, nobody is near it.
      return { ref: setPlace, inView: place !== null && inView }
    },
  }
})

const AROUND = 'În jurul acestei achiziții'
/** An offer the release holds as refused, its title served. */
const refused = mapReleasePurchase(rawReleaseDetail({ ...SERVED_TEXT, outcome: 'refused', finalizationDay: '2025-05-12', counted: false, countedValue: null }), NO_NAMES)

function open(purchase: DirectPurchase) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ProcurementDirectPurchasePage id={purchase.id} initialData={{ id: purchase.id, purchase }} />
    </QueryClientProvider>,
  )
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

beforeEach(() => {
  reads.context.mockReset().mockImplementation(() => Promise.resolve(dpContext()))
})

describe('what stands around a purchase', () => {
  it('is not in the server’s page, which holds the purchase, the band’s heading and its two parties', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={createTestQueryClient()}>
        <ProcurementDirectPurchasePage id={directPurchase().id} initialData={{ id: directPurchase().id, purchase: directPurchase() }} />
      </QueryClientProvider>,
    )
    expect(html).toContain('Aranjamente florale')
    expect(html).toContain('Alte achiziții între ele')
    expect(html).toContain('/procurement/institutions/')
    expect(html).not.toContain(AROUND)
  })

  it('is asked once, when the reader comes within a screen of its band', async () => {
    open(directPurchase())
    await settle()
    expect(reads.context).not.toHaveBeenCalled()
    expect(reader.margin).toBe('100% 0px')
    act(() => reader.come())
    expect(await screen.findByText(AROUND)).toBeInTheDocument()
    await settle()
    expect(reads.context).toHaveBeenCalledTimes(1)
  })

  it('can be asked again after a failed read, with its place gone', async () => {
    reads.context.mockRejectedValue(new Error('down'))
    open(directPurchase())
    act(() => reader.come())
    const retry = await screen.findByRole('button', { name: /Încearcă din nou/u })
    const asked = reads.context.mock.calls.length
    reads.context.mockResolvedValue(dpContext())
    fireEvent.click(retry)
    expect(await screen.findByText(AROUND)).toBeInTheDocument()
    expect(reads.context).toHaveBeenCalledTimes(asked + 1)
  })

  it('is asked with the page for a refused offer: its redo stands in the head, in room kept for it', async () => {
    let answer: (context: DpContext) => void = () => undefined
    reads.context.mockImplementation(() => new Promise<DpContext>((resolve) => (answer = resolve)))
    const { container } = open(refused)
    await waitFor(() => expect(reads.context).toHaveBeenCalledTimes(1))
    const room = container.querySelector<HTMLElement>('.min-h-18')
    expect(room).toBeEmptyDOMElement()
    await act(async () => answer(dpContext({ others: [{ id: 'redo', code: null, title: refused.title, value: 20000, date: '2025-05-13', done: true }] })))
    expect(room).toContainElement(await screen.findByRole('link', { name: /Refăcută/u }))
  })

  it('waits for the reader for an offer whose title is withheld: no redo can be named', async () => {
    const { container } = open({ ...refused, withheldText: { ...refused.withheldText, title: true } })
    await settle()
    expect(reads.context).not.toHaveBeenCalled()
    expect(container.querySelector('.min-h-18')).toBeNull()
    act(() => reader.come())
    await waitFor(() => expect(reads.context).toHaveBeenCalledTimes(1))
  })

  it('waits for the reader for a legacy offer too: the purchases around it are never read, so no redo can be found', async () => {
    const { container } = open(directPurchase({ status: 'cancelled', value: null }, { supplierRejectionReason: 'pret incorect' }))
    await settle()
    expect(reads.context).not.toHaveBeenCalled()
    expect(container.querySelector('.min-h-18')).toBeNull()
  })

  it('is left to the purchase’s own address while a legacy one is being replaced', async () => {
    const client = createTestQueryClient()
    client.setQueryData(procurementDirectPurchaseKeys.purchase('10120196'), refused)
    render(
      <QueryClientProvider client={client}>
        <ProcurementDirectPurchasePage id="10120196" />
      </QueryClientProvider>,
    )
    act(() => reader.come())
    await settle()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(reads.context).not.toHaveBeenCalled()
  })

  it('waits again when another purchase takes the page: near the first is not near the second', async () => {
    const client = createTestQueryClient()
    const shown = (purchase: DirectPurchase) => (
      <QueryClientProvider client={client}>
        <ProcurementDirectPurchasePage id={purchase.id} initialData={{ id: purchase.id, purchase }} />
      </QueryClientProvider>
    )
    reads.context.mockImplementation(() => new Promise(() => undefined))
    const view = render(shown(directPurchase()))
    act(() => reader.come())
    await waitFor(() => expect(reads.context).toHaveBeenCalledTimes(1))
    view.rerender(shown(directPurchase({ id: '10120197' })))
    await settle()
    expect(reads.context).toHaveBeenCalledTimes(1)
    act(() => reader.come())
    await waitFor(() => expect(reads.context).toHaveBeenCalledTimes(2))
  })

  it.each<[string, DirectPurchase]>([
    ['with no code for the buyer', directPurchase({ authority: { cui: null, name: 'Banca Nationala a Romaniei', displayName: 'Banca Nationala a Romaniei' } })],
    ['whose supplier is withheld', { ...directPurchase(), supplier: { cui: '30111222', name: '', identity: null, hasBudget: false, withheld: 'natural-person' } }],
    ['whose supplier is listed by its code only', mapReleasePurchase(rawReleaseDetail({ supplier: { displayKind: 'code_only', partyId: null, name: null, fiscalCode: '30111223' } }), NO_NAMES)],
  ])('is never asked for a purchase %s', async (_name, purchase) => {
    open(purchase)
    act(() => reader.come())
    await settle()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(reads.context).not.toHaveBeenCalled()
  })
})
