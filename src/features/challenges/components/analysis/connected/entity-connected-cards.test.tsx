import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { results } from '@/features/court-audits/test/fixtures'
import { buyerProfile } from '@/features/procurement/lib/buyer.fixture'
import { downLanes, portfolioFigures, portfolioRows } from '@/features/public-enterprises/lib/authority-portfolio-model'
import { portfolioFixture } from '@/features/public-enterprises/lib/test/portfolio-fixture'
import type { EnterprisesModel, PnrrModel, ReadState } from './entity-connected-data'
import { EntityConnectedCards } from './entity-connected-cards'

const reads = vi.hoisted(() => ({ audits: { kind: 'none' } as unknown, enterprises: { kind: 'none' } as unknown, pnrr: { kind: 'none' } as unknown, procurement: { kind: 'none' } as unknown }))
vi.mock('@tanstack/react-router', () => ({ useMatches: () => false, Link: ({ children }: { readonly children: ReactNode }) => <a href="/">{children}</a> }))
vi.mock('./use-entity-audit-reports', () => ({ useEntityAuditReports: () => reads.audits }))
vi.mock('./use-entity-procurement', () => ({ useEntityProcurement: () => reads.procurement }))
vi.mock('./entity-connected-data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./entity-connected-data')>()),
  useEntityEnterprises: () => reads.enterprises,
  useEntityPnrr: () => reads.pnrr,
}))

const portfolio = portfolioFixture('4374474')
const rows = portfolioRows(portfolio)
const enterprises: ReadState<EnterprisesModel> = { kind: 'ready', data: { portfolio, rows, down: downLanes(portfolio), figures: portfolioFigures(rows) } }
const pnrr: ReadState<PnrrModel> = {
  kind: 'ready',
  data: {
    projectCount: 23,
    statuses: [{ value: 'FINALIZAT', count: 7 }],
    asOf: '2026-10-15',
    projects: { kind: 'ready', data: { rows: [], complete: true } },
    value: { value: '399400000.00', covered: 23, complete: true },
    paid: { kind: 'withheld' },
    physical: { mean: 0.76, covered: 23 },
    financial: { mean: 0.57, covered: 23 },
  },
}

const cards = () => [...document.querySelectorAll('[data-testid^="entity-card-"]')].map((card) => card.getAttribute('data-testid'))

describe('EntityConnectedCards', () => {
  beforeEach(() => {
    reads.audits = { kind: 'none' }
    reads.enterprises = enterprises
    reads.pnrr = pnrr
    reads.procurement = { kind: 'none' }
  })

  it('shows the other cards while the audit read is slow or fails, then places the reports last', () => {
    const page = <EntityConnectedCards cui="1000000" year={2024} locale="ro" onOpenView={vi.fn()} />
    for (const kind of ['loading', 'error']) {
      reads.audits = { kind }
      const { unmount } = render(page)
      expect(cards()).toEqual(['entity-card-enterprises', 'entity-card-pnrr'])
      unmount()
    }
    reads.audits = { kind: 'ready', data: results() }
    render(page)
    expect(cards()).toEqual(['entity-card-enterprises', 'entity-card-pnrr', 'entity-card-audit-reports'])
  })

  it('puts the procurement card first, before the enterprises and PNRR (owner, 6 Dec 2026)', () => {
    reads.procurement = { kind: 'ready', data: buyerProfile() }
    render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(cards()).toEqual(['entity-card-procurement', 'entity-card-enterprises', 'entity-card-pnrr'])
  })

  it('opens the procurement view from its card', () => {
    reads.procurement = { kind: 'ready', data: buyerProfile() }
    const onOpenView = vi.fn()
    render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={onOpenView} />)
    fireEvent.click(screen.getByRole('button', { name: /Vezi achizițiile/u }))
    expect(onOpenView).toHaveBeenCalledWith('contracts')
  })

  it('shows the procurement card alone for an institution with no enterprises and no PNRR projects', () => {
    reads.enterprises = { kind: 'none' }
    reads.pnrr = { kind: 'none' }
    reads.procurement = { kind: 'ready', data: buyerProfile() }
    render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(cards()).toEqual(['entity-card-procurement'])
  })

  it('waits for the procurement read before showing any card, so none is pushed down', () => {
    reads.procurement = { kind: 'loading' }
    const { container } = render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('stacks the enterprises card, then the PNRR card, one after another in one column', () => {
    render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(cards()).toEqual(['entity-card-enterprises', 'entity-card-pnrr'])
    const [first, second] = [screen.getByTestId('entity-card-enterprises'), screen.getByTestId('entity-card-pnrr')]
    expect(first.parentElement).toBe(second.parentElement)
    expect(first.parentElement?.className ?? '').not.toMatch(/grid|flex-row/u)
  })

  it('dates the PNRR card’s financial percentage, which is older than the list, and nothing when there is none', () => {
    const ready = pnrr as Extract<typeof pnrr, { kind: 'ready' }>
    const show = () => render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    const { unmount } = show()
    expect(screen.getByTestId('entity-card-pnrr')).toHaveTextContent('Datele MIPE din 15 octombrie 2026. Paid: financial progress, end of October 2025.')
    unmount()

    reads.pnrr = { kind: 'ready', data: { ...ready.data, financial: null } }
    show()
    expect(screen.getByTestId('entity-card-pnrr')).not.toHaveTextContent('October 2025')
  })

  it('opens each card’s view from its button', () => {
    const onOpenView = vi.fn()
    render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={onOpenView} />)
    fireEvent.click(screen.getByRole('button', { name: /Vezi întreprinderile/u }))
    fireEvent.click(screen.getByRole('button', { name: /Vezi proiectele/u }))
    expect(onOpenView.mock.calls).toEqual([['public-enterprises'], ['pnrr']])
  })

  it('shows no card without data: none, a failed read or one still reading', () => {
    for (const state of [{ kind: 'none' }, { kind: 'error', retry: vi.fn() }, { kind: 'loading' }]) {
      reads.enterprises = state
      reads.pnrr = state
      const { container, unmount } = render(<EntityConnectedCards cui="4406347" year={2025} locale="ro" onOpenView={vi.fn()} />)
      expect(container).toBeEmptyDOMElement()
      unmount()
    }
  })

  it('waits until every read has settled, then shows the cards at once: nothing is inserted above a card already shown', () => {
    reads.pnrr = { kind: 'loading' }
    const loading = render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(loading.container).toBeEmptyDOMElement()
    loading.unmount()
    reads.pnrr = pnrr
    reads.enterprises = { kind: 'loading' }
    const enterprisesLoading = render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(enterprisesLoading.container).toBeEmptyDOMElement()
    enterprisesLoading.unmount()
    reads.enterprises = enterprises
    reads.pnrr = { kind: 'ready', data: { ...(pnrr as Extract<typeof pnrr, { kind: 'ready' }>).data, projects: { kind: 'loading' } } }
    const projectsLoading = render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(projectsLoading.container).toBeEmptyDOMElement()
  })

  it('keeps the other card when only one source has data', () => {
    reads.enterprises = { kind: 'none' }
    render(<EntityConnectedCards cui="25502860" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(cards()).toEqual(['entity-card-pnrr'])
  })

  it('counts enterprises, never summing their money', () => {
    render(<EntityConnectedCards cui="4374474" year={2025} locale="ro" onOpenView={vi.fn()} />)
    expect(screen.getByTestId('entity-card-enterprises').textContent).not.toMatch(/lei/u)
  })
})
