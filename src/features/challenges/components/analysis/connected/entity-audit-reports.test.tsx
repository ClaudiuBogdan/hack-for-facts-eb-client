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
      <EntityAuditReportsView cui="1000000" locale="ro" entityName="Comuna Exemplu" onMainView={open} />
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
    expect(card.getByText(/Audit financiar · raport din 5 februarie 2024 · nr. EX-7/)).toBeInTheDocument()
    fireEvent.click(card.getByText('Vezi rapoartele'))
    expect(open).toHaveBeenCalledWith('audit-reports')
    expect(screen.queryByText('Comuna Exemplu')).toBeNull()
    expect(screen.getByText(report.title)).toHaveAttribute('lang', 'ro')
    expect(screen.getByText(report.title).closest('a')).toHaveAttribute('target', '_blank')
    expect(screen.getByText('Rapoartele de audit din toată țara')).toHaveAttribute('href', '/audit-reports')
    expect(screen.getAllByText(/citit la 8 martie 2025.*Lipsa unui raport.*Nu toate rapoartele/)).toHaveLength(2)
  })

  it('shows all rows in API order, keeping the latest on the card and the Court’s distinct label in the view', async () => {
    read.mockResolvedValue({ courtAuditReports: results([report, {
      ...report, id: 'exemplu-6', date: '2023-01-03', title: 'Raport anterior', auditedBody: 'Serviciul Exemplu', reportNumber: null,
    }]) })
    show()
    const card = within(await screen.findByTestId('entity-card-audit-reports'))
    expect(card.getByText('2')).toBeInTheDocument()
    expect(card.queryByText(/ianuarie/)).toBeNull()
    expect(screen.getByText('Serviciul Exemplu')).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent(report.title)
    expect(rows[1]).toHaveTextContent('Raport anterior')
    expect(rows[0]).toHaveTextContent('Audit financiar · raport din 5 februarie 2024')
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
