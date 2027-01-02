import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { report, results } from '@/features/court-audits/test/fixtures'
import { EntityAuditReportsView } from './entity-audit-reports-view'
import { EntityConnectedCards } from './entity-connected-cards'
import { useEntityConnectedPresence } from './use-entity-connected-presence'

const read = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: read }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { readonly to: string; readonly children: ReactNode }) => <a href={to}>{children}</a>,
}))
vi.mock('@/features/pnrr/hooks/use-pnrr-live-data', () => ({
  usePnrrLiveStatus: () => ({}), usePnrrLiveProjectFacets: () => ({}),
}))
vi.mock('./use-entity-procurement', () => ({ useEntityProcurement: () => ({ kind: 'none' }) }))
vi.mock('./entity-connected-data', () => ({
  useEntityEnterprises: () => ({ kind: 'none' }), useEntityPnrr: () => ({ kind: 'none' }),
}))

function Presence() {
  const { audits } = useEntityConnectedPresence('1000000')
  return <span>{audits ? 'present' : 'absent'}</span>
}

function show() {
  const open = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Presence />
      <EntityConnectedCards cui="1000000" year={2024} locale="ro" onOpenView={open} />
      <EntityAuditReportsView cui="1000000" locale="ro" onMainView={open} />
    </QueryClientProvider>,
  )
  return open
}

describe('the institution’s audit reports', () => {
  beforeEach(() => { read.mockReset() })

  it('shares one public read across presence, card and view', async () => {
    read.mockResolvedValue({ courtAuditReports: results() })
    const open = show()
    const card = within(await screen.findByTestId('entity-card-audit-reports'))
    expect(screen.getByText('present')).toBeInTheDocument()
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith(expect.any(String), {
      filter: { entityCui: { eq: '1000000' } }, page: 1, pageSize: 100,
    }, expect.objectContaining({ auth: 'none' }))
    expect(card.getByText('1')).toBeInTheDocument()
    expect(card.getByText('Audit financiar')).toBeInTheDocument()
    expect(card.getByText('5 feb. 2024')).toBeInTheDocument()
    expect(card.getByText('Catalog citit la 8 martie 2025. Nu toate rapoartele din catalog apar aici.')).toBeInTheDocument()
    fireEvent.click(card.getByText('Vezi raportul'))
    expect(open).toHaveBeenCalledWith('audit-reports')
    expect(screen.queryByText('Comuna Exemplu')).toBeNull()
    expect(screen.getByText(report.title)).toHaveAttribute('lang', 'ro')
    expect(screen.getByText(report.title).closest('a')).toHaveAttribute('target', '_blank')
    expect(screen.getByText('Caută la altă instituție')).toHaveAttribute('href', '/audit-reports')
    fireEvent.click(screen.getByRole('button', { name: /Catalog citit la 8 martie 2025/ }))
    expect(await screen.findByText('Lipsa unui raport nu înseamnă că instituția nu a fost auditată.')).toBeInTheDocument()
  })

  it('shows every report under its year, the three newest on the card, and the Court’s label where it is another name', async () => {
    const of = (id: string, date: string, more = {}) => ({ ...report, id, date, title: `Raport ${id}`, ...more })
    read.mockResolvedValue({ courtAuditReports: results([
      of('d', '2024-05-02'), of('c', '2024-02-01'), of('b', '2023-07-01', { auditedBody: 'Serviciul Exemplu Vechi' }), of('a', '2023-01-03'),
    ]) })
    show()
    const card = within(await screen.findByTestId('entity-card-audit-reports'))
    expect(card.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Audit financiar2 mai 2024', 'Audit financiar1 feb. 2024', 'Audit financiarîn catalog: Serviciul Exemplu Vechi1 iul. 2023'])
    expect(card.getByText('Vezi toate cele 4 rapoarte')).toBeInTheDocument()
    const year = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('listitem')
    expect(year('2024').map(item => item.textContent)).toEqual([expect.stringContaining('Raport d'), expect.stringContaining('Raport c')])
    expect(year('2023')[0]).toHaveTextContent('în catalog: Serviciul Exemplu Vechi')
    expect(year('2023')[1]).not.toHaveTextContent('în catalog')
  })

  it('says on the card too what a date from the catalogue is, and the Court’s other name', async () => {
    read.mockResolvedValue({ courtAuditReports: results([{ ...report, isFollowUp: true, dateKind: 'catalogue', auditedBody: 'Serviciul Exemplu' }]) })
    show()
    const card = within(await screen.findByTestId('entity-card-audit-reports'))
    expect(card.getByRole('listitem')).toHaveTextContent('Verificarea măsurilorîn catalog: Serviciul Exemplu5 feb. 2024data auditului verificat')
  })

  it('keeps an empty institution out of the menu and cards', async () => {
    read.mockResolvedValue({ courtAuditReports: results([]) })
    const open = show()
    expect(await screen.findByText(/Nu apar rapoarte/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('Înapoi la execuția bugetară'))
    expect(open).toHaveBeenCalledOnce()
    expect(screen.getByText('absent')).toBeInTheDocument()
    expect(screen.queryByTestId('entity-card-audit-reports')).toBeNull()
  })

  it('says in the view that a failed read is one, with a retry, and shows no card or entry', async () => {
    read.mockRejectedValue(new Error('unavailable'))
    show()
    expect(await screen.findByText(/Rapoartele de audit: nu s-a putut citi acum/)).toBeInTheDocument()
    expect(screen.getByText('absent')).toBeInTheDocument()
    expect(screen.queryByTestId('entity-card-audit-reports')).toBeNull()
    expect(read).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByText('Încearcă din nou'))
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
  })
})
