import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { downLanes, portfolioFigures, portfolioRows } from '@/features/public-enterprises/lib/authority-portfolio-model'
import { portfolioFixture } from '@/features/public-enterprises/lib/test/portfolio-fixture'
import { SEVERAL_STATES, type EnterprisesModel, type PnrrModel, type ReadState } from './entity-connected-data'
import { EntityEnterprisesView } from './entity-enterprises-view'
import { EntityPnrrView } from './entity-pnrr-view'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: Record<string, string> }) => (
    <a href={Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to) + (search?.lang ? `?lang=${search.lang}` : '')} {...props}>
      {children}
    </a>
  ),
}))

const reads = vi.hoisted(() => ({ enterprises: { kind: 'none' } as unknown, pnrr: { kind: 'none' } as unknown }))
vi.mock('./entity-connected-data', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./entity-connected-data')>()),
  useEntityEnterprises: () => reads.enterprises,
  useEntityPnrr: () => reads.pnrr,
}))

const portfolio = portfolioFixture('4374474')
const rows = portfolioRows(portfolio)
const enterprises: ReadState<EnterprisesModel> = { kind: 'ready', data: { portfolio, rows, down: downLanes(portfolio), figures: portfolioFigures(rows) } }
const project = {
  projectKey: 'pk-1',
  contractTitle: 'MODERNIZAREA TRANSPORTULUI PUBLIC',
  contractNumber: '135197',
  status: 'ÎN IMPLEMENTARE',
  totalValueRon: '123400000',
  physicalProgressRatio: 0.71,
  financialProgressRatio: 0.14,
}
const pnrr: ReadState<PnrrModel> = {
  kind: 'ready',
  data: {
    projectCount: 1,
    statuses: [{ value: 'ÎN IMPLEMENTARE', count: 1 }],
    asOf: '2026-10-15',
    projects: { kind: 'ready', data: { rows: [project as never], complete: true } },
    value: { value: '123400000.00', covered: 1, complete: true },
    paid: { kind: 'withheld' },
    physical: { mean: 0.71, covered: 1 },
    financial: { mean: 0.14, covered: 1 },
  },
}

describe('EntityEnterprisesView', () => {
  beforeEach(() => {
    reads.enterprises = enterprises
  })

  it('counts the enterprises, lists each linked to its page, and leads to the full analysis', () => {
    render(<EntityEnterprisesView cui="4374474" locale="ro" onMainView={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Întreprinderi publice' })).toBeInTheDocument()
    expect(screen.getByText(`Cu bilanț pe ${portfolio.financialYear}`)).toBeInTheDocument()
    const first = rows[0]!.enterprise
    expect(screen.getAllByRole('link').some((link) => link.getAttribute('href') === `/public-enterprises/${first.cui}`)).toBe(true)
    expect(screen.getByRole('link', { name: /Analiza completă/u })).toHaveAttribute('href', '/public-enterprises/authorities/4374474')
  })

  it('keeps an English reader on English pages', () => {
    render(<EntityEnterprisesView cui="4374474" locale="en" onMainView={vi.fn()} />)
    for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('href', expect.stringMatching(/\?lang=en$/u))
  })

  it('says a failed read, and reads again on request', () => {
    const retry = vi.fn()
    reads.enterprises = { kind: 'error', retry }
    render(<EntityEnterprisesView cui="4374474" locale="ro" onMainView={vi.fn()} />)
    expect(screen.getByRole('status')).toHaveTextContent('nu s-a putut citi acum')
    fireEvent.click(screen.getByRole('button', { name: 'Încearcă din nou' }))
    expect(retry).toHaveBeenCalled()
  })

  it('opened for an institution with none (a shared link), says so and offers the main view', () => {
    reads.enterprises = { kind: 'none' }
    const onMainView = vi.fn()
    render(<EntityEnterprisesView cui="4406347" locale="ro" onMainView={onMainView} />)
    expect(screen.getByText(/nu apare ca autoritate a vreunei întreprinderi publice/u)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /execuția bugetară/u }))
    expect(onMainView).toHaveBeenCalled()
  })
})

describe('EntityPnrrView', () => {
  beforeEach(() => {
    reads.pnrr = pnrr
  })

  it('gives the beneficiary’s totals, its projects by status and the largest, and leads to all its projects', () => {
    render(<EntityPnrrView cui="4270740" locale="ro" onMainView={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 2, name: 'PNRR' })).toBeInTheDocument()
    expect(screen.getByText('nepublicat')).toBeInTheDocument()
    const largest = screen.getByRole('region', { name: /Cele mai mari proiecte/u })
    expect(within(largest).getByRole('link', { name: 'Modernizarea transportului public' })).toHaveAttribute('href', '/pnrr/proiecte/pk-1')
    expect(screen.getByRole('link', { name: /Toate proiectele/u })).toHaveAttribute('href', '/pnrr/organizatii/4270740')
  })

  it('keeps an English reader on English pages', () => {
    render(<EntityPnrrView cui="4270740" locale="en" onMainView={vi.fn()} />)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/pnrr/proiecte/pk-1?lang=en', '/pnrr/organizatii/4270740?lang=en'])
  })

  it('says in two words that a title is not shown, tells two such projects apart, and gives the reason once', () => {
    const ready = pnrr as Extract<typeof pnrr, { kind: 'ready' }>
    const untitled = (projectKey: string, contractNumber: string, flag: string | null) => ({ ...project, projectKey, contractNumber, componentCode: 'C5', contractTitle: null, contractTitleWithheld: flag }) as never
    const withRows = (rows: readonly never[]) => ({ kind: 'ready', data: { ...ready.data, projects: { kind: 'ready', data: { rows, complete: true } } } })
    reads.pnrr = withRows([untitled('pk-2', '200', 'privacy'), untitled('pk-3', '300', 'privacy')])
    const { unmount } = render(<EntityPnrrView cui="4270740" locale="ro" onMainView={vi.fn()} />)
    expect(screen.getByRole('link', { name: 'Titlu neafișat, Contractul 200, C5' })).toHaveAttribute('href', '/pnrr/proiecte/pk-2')
    expect(screen.getByRole('link', { name: 'Titlu neafișat, Contractul 300, C5' })).toHaveAttribute('href', '/pnrr/proiecte/pk-3')
    expect(screen.getAllByText('Titlul nu este afișat, deoarece poate conține numele unei persoane.')).toHaveLength(1)
    unmount()

    // Without the flag, today's name: the contract.
    reads.pnrr = withRows([untitled('pk-4', '400', null)])
    render(<EntityPnrrView cui="4270740" locale="ro" onMainView={vi.fn()} />)
    expect(screen.getByRole('link', { name: 'Contractul 400' })).toBeInTheDocument()
    expect(screen.queryByText(/nu este afișat/u)).not.toBeInTheDocument()
  })

  it('names the projects whose rows stand in several states, and starts such a project’s line with its contract', () => {
    const ready = pnrr as Extract<typeof pnrr, { kind: 'ready' }>
    const several = { ...project, projectKey: 'pk-5', status: null } as never
    reads.pnrr = { kind: 'ready', data: { ...ready.data, statuses: [{ value: SEVERAL_STATES, count: 1 }], projects: { kind: 'ready', data: { rows: [several], complete: true } } } }
    const { unmount } = render(<EntityPnrrView cui="2842889" locale="ro" onMainView={vi.fn()} />)
    expect(screen.getByText('Stări diferite').nextElementSibling).toHaveTextContent('1')
    expect(screen.getByText('contract 135197').parentElement).toHaveTextContent(/^contract 135197$/u)
    unmount()

    reads.pnrr = { kind: 'ready', data: { ...ready.data, statuses: [] } }
    render(<EntityPnrrView cui="2842889" locale="ro" onMainView={vi.fn()} />)
    expect(screen.queryByText('Proiectele după stare')).not.toBeInTheDocument()
    expect(screen.getByText('contract 135197').parentElement).toHaveTextContent(/^În implementare·contract 135197$/u)
  })

  it('holds the place of the states while the list is read, and lets it go when the list cannot be read', () => {
    const ready = pnrr as Extract<typeof pnrr, { kind: 'ready' }>
    const show = (projects: PnrrModel['projects']) => {
      reads.pnrr = { kind: 'ready', data: { ...ready.data, statuses: [], projects } }
      return <EntityPnrrView cui="2842889" locale="ro" onMainView={vi.fn()} />
    }
    const place = () => screen.getByRole('region', { name: 'PNRR' }).querySelector('[aria-busy="true"]')
    const { rerender } = render(show({ kind: 'loading' }))
    expect(place()).toBeInTheDocument()
    rerender(show({ kind: 'error', retry: vi.fn() }))
    expect(place()).not.toBeInTheDocument()
  })

  it('says progress was not read when the project list failed, never „not reported"', () => {
    const ready = pnrr as Extract<typeof pnrr, { kind: 'ready' }>
    reads.pnrr = { kind: 'ready', data: { ...ready.data, projects: { kind: 'error', retry: vi.fn() }, value: null, physical: null, financial: null } }
    render(<EntityPnrrView cui="4270740" locale="ro" onMainView={vi.fn()} />)
    expect(screen.queryByText('neraportat')).not.toBeInTheDocument()
    expect(screen.getAllByText('nu s-a putut citi acum').length).toBeGreaterThanOrEqual(2)
  })

  it.each([
    ['under the mean and under the projects', {}, 0.14, [true, true]],
    ['not under the mean when it is not shown', { physical: null }, 0.14, [false, true]],
    ['not under the projects when none of those shown has one', {}, null, [true, false]],
  ])('dates the financial percentages, which are older than the list, %s', (_where, totals, financialProgressRatio, [mean, list]) => {
    const ready = pnrr as Extract<typeof pnrr, { kind: 'ready' }>
    const row = { ...project, financialProgressRatio }
    reads.pnrr = { kind: 'ready', data: { ...ready.data, ...totals, projects: { kind: 'ready', data: { rows: [row as never], complete: true } } } }
    render(<EntityPnrrView cui="4270740" locale="ro" onMainView={vi.fn()} />)
    const dates = (region: string) => within(screen.getByRole('region', { name: region })).queryAllByText('Paid: financial progress, end of October 2025.')

    expect(dates('PNRR')).toHaveLength(mean ? 1 : 0)
    expect(dates('Cele mai mari proiecte, după valoare')).toHaveLength(list ? 1 : 0)
  })

  it('opened for an institution with no projects, says so and offers the main view', () => {
    reads.pnrr = { kind: 'none' }
    const onMainView = vi.fn()
    render(<EntityPnrrView cui="4406347" locale="ro" onMainView={onMainView} />)
    expect(screen.getByText(/nu apare ca beneficiar al vreunui proiect PNRR/u)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /execuția bugetară/u }))
    expect(onMainView).toHaveBeenCalled()
  })
})
