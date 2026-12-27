import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import type { CompanyPnrrContract } from '../../api/company-pnrr-contracts'
import { contractRoleText } from '../../lib/company-profile-text'
import { CompanyPnrrContracts } from './company-pnrr-contracts'

const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<object>()), graphqlQuery }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params, 'aria-label': label }: { readonly children: ReactNode; readonly params?: { readonly projectKey?: string }; readonly 'aria-label'?: string }) => (
    <a href={`/pnrr/proiecte/${params?.projectKey ?? ''}`} aria-label={label}>
      {children}
    </a>
  ),
}))

/** Contracts of PNRR beneficiaries that name the company (owner, 25 December 2026). Every name and key is invented. */

const contract = (index: number, fields: Record<string, unknown> = {}) => ({
  contractorKey: `contractor-${index}`,
  role: 'winning_bidder',
  signedAt: '2025-12-18',
  beneficiaryName: `CUMPĂRĂTOR ${index} S.R.L.`,
  fullContractValue: '87141441.00',
  winnerCount: 1,
  helperCount: 0,
  projectKey: null,
  ...fields,
})
const answer = (nodes: readonly unknown[], totalCount = nodes.length) => ({ pnrrFirmContracts: { totalCount, capturedAt: nodes.length ? '2026-05-19' : null, nodes } })

function renderContracts(enabled = true) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <CompanyPnrrContracts cui="37443961" enabled={enabled} />
    </QueryClientProvider>,
  )
}
const list = () => screen.findByRole('region', { name: 'Contracte cu beneficiari PNRR' })

beforeEach(() => {
  graphqlQuery.mockReset()
})

describe('contractRoleText', () => {
  const role = (fields: Partial<CompanyPnrrContract>) => contractRoleText({ role: 'winning_bidder', winnerCount: 1, helperCount: 0, ...fields })

  it('names the company’s part in the contract, and nothing for a role it does not know', () => {
    expect(role({})).toBe('singur câștigător')
    expect(role({ helperCount: 2 })).toBe('singur câștigător, cu subcontractori sau terți susținători')
    expect(role({ winnerCount: 3, helperCount: 2 })).toBe('una din 3 firme câștigătoare')
    expect(role({ role: 'association_leader', winnerCount: 3 })).toBe('lider de asociere, una din 3 firme')
    expect(role({ role: 'subcontractor' })).toBe('subcontractor')
    expect(role({ role: 'third_party_support' })).toBe('terț susținător')
    expect(role({ role: 'unknown' })).toBeNull()
  })
})

describe('CompanyPnrrContracts', () => {
  it('lists each contract with its buyer, date, the company’s part and the whole contract’s value, and the date of the data', async () => {
    graphqlQuery.mockResolvedValue(
      answer([contract(1, { projectKey: 'pnrr-project-v1:abc', helperCount: 1 }), contract(2, { fullContractValue: '0.00' }), contract(3, { fullContractValue: null })]),
    )
    renderContracts()
    const region = within(await list())
    const [first, second, third] = region.getAllByRole('listitem')
    expect(first).toHaveTextContent(/2025.*CUMPĂRĂTOR 1 S\.R\.L\..*singur câștigător, cu subcontractori sau terți susținători.*87[.,]1.*lei\s*tot contractul$/u)
    expect(within(first!).getByRole('link', { name: 'Proiectul PNRR al cumpărătorului, CUMPĂRĂTOR 1 S.R.L.' })).toHaveAttribute('href', '/pnrr/proiecte/pnrr-project-v1:abc')
    // No project, no link; zero as declared; no value is no zero.
    expect(within(second!).queryByRole('link')).toBeNull()
    expect(second).toHaveTextContent(/0\slei\s*tot contractul$/u)
    expect(third).toHaveTextContent(/—\s*tot contractul$/u)
    expect(region.getByText('Valoarea întregului contract, declarată de cumpărător')).toBeInTheDocument()
    expect(region.getByText(/^Date din 19 .+ 2026, de pe platforma proiecte\.pnrr\.gov\.ro\.$/u)).toBeInTheDocument()
    // Nothing is added up.
    expect(document.body.textContent).not.toMatch(/total|174[.,]3/iu)
  })

  it('shows the newest five, and the rest on request', async () => {
    graphqlQuery.mockResolvedValue(answer(Array.from({ length: 14 }, (_, index) => contract(index))))
    renderContracts()
    const region = within(await list())
    expect(region.getAllByRole('listitem')).toHaveLength(5)
    fireEvent.click(region.getByRole('button', { name: 'Arată toate cele 14', expanded: false }))
    expect(region.getAllByRole('listitem')).toHaveLength(14)
    fireEvent.click(region.getByRole('button', { name: 'Arată mai puține', expanded: true }))
    expect(region.getAllByRole('listitem')).toHaveLength(5)
    expect(region.queryByText(/cele mai noi/u)).toBeNull()
  })

  it('says how many of all it shows when the API lists more than one read may ask', async () => {
    graphqlQuery.mockResolvedValue(answer(Array.from({ length: 100 }, (_, index) => contract(index)), 209))
    renderContracts()
    const region = within(await list())
    // Before and after the list is opened.
    expect(region.getByText(/^Sunt aici cele mai noi 100 din 209\./u)).toBeInTheDocument()
    fireEvent.click(region.getByRole('button', { name: 'Arată toate cele 100' }))
    expect(region.getAllByRole('listitem')).toHaveLength(100)
    expect(region.getByText(/^Sunt aici cele mai noi 100 din 209\./u)).toBeInTheDocument()
  })

  it('has no part for a company in no contract, and is not asked for one whose page is closed', async () => {
    graphqlQuery.mockResolvedValue(answer([]))
    const { container, unmount } = renderContracts()
    await waitFor(() => expect(graphqlQuery).toHaveBeenCalledTimes(1))
    expect(graphqlQuery.mock.calls[0]?.[1]).toEqual({ cui: '37443961', first: 100 })
    expect(container).toBeEmptyDOMElement()
    unmount()
    expect(renderContracts(false).container).toBeEmptyDOMElement()
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('says a failed read as failed, and reads it again', async () => {
    graphqlQuery.mockRejectedValueOnce(new Error('down')).mockResolvedValue(answer([contract(1)]))
    renderContracts()
    fireEvent.click(within(await list()).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await screen.findByText('CUMPĂRĂTOR 1 S.R.L.')).toBeInTheDocument()
  })
})
