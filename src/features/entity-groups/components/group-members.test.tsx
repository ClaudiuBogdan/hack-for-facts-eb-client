import type { ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { i18n } from '@lingui/core'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createTestQueryClient, render, screen, within } from '@/test/test-utils'
import type { ReportPeriodInput } from '@/schemas/reporting'
import type { GroupFilterBase, GroupIdentity } from '../api/group-queries'
import type { GroupView } from '../lib/group-search'

const fetchEntityAnalyticsMock = vi.fn()

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children, to, params, search, className }: { readonly children: ReactNode; readonly to: string; readonly params: { readonly cui: string }; readonly search: Record<string, unknown>; readonly className?: string }) => (
    <a className={className} href={`${to.replace('$cui', params.cui)}?${new URLSearchParams(Object.entries(search).map(([key, value]) => [key, String(value)])).toString()}`}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/api/entity-analytics', () => ({ fetchEntityAnalytics: fetchEntityAnalyticsMock, fetchCompleteAggregatedLineItems: vi.fn() }))

const { GroupMembers } = await import('./group-members')

const PERIOD: ReportPeriodInput = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }
const VIEW: GroupView = { name: null, year: 2025, periodType: 'YEAR', quarter: 'Q1', month: '01', reportType: 'PRINCIPAL_AGGREGATED', measure: 'total', mapKey: 'expenses', excludeTransfers: false }

const identity = (cui: string, name: string): GroupIdentity => ({ cui, name, isUat: true, category: 'uat_sector', territorialSirutaCode: null, localityName: null, countyName: null })
const node = (cui: string, total: number) => ({ entity_cui: cui, population: 300_000, amount: total, total_amount: total, per_capita_amount: total / 300_000 })

const BUCHAREST: readonly (readonly [string, string, number])[] = [
  ['4204038', 'SECTORUL 2', 2_400_000_000],
  ['4267117', 'MUNICIPIUL BUCURESTI', 10_220_000_000],
  ['4316422', 'SECTORUL 3', 2_300_000_000],
  ['4340730', 'SECTORUL 4', 2_100_000_000],
  ['4420465', 'SECTORUL 5', 2_000_000_000],
  ['4433953', 'SECTORUL 6', 2_080_000_000],
  ['4505359', 'SECTORUL 1', 2_500_000_000],
]

function renderMembers(identities: readonly GroupIdentity[], headerAction?: ReactNode, measure: GroupFilterBase['measure'] = 'total') {
  const base: GroupFilterBase = { cuis: identities.map((entry) => entry.cui), reportType: 'PRINCIPAL_AGGREGATED', measure }
  return render(<GroupMembers members={identities} base={base} reportPeriod={PERIOD} view={{ ...VIEW, measure }} locale="ro" headerAction={headerAction} />, { queryClient: createTestQueryClient() })
}

const rowsOf = () => within(screen.getByTestId('entity-group-members')).getAllByRole('listitem')

describe('GroupMembers', () => {
  // The page's figures in Romanian („43,3%"), as the app formats them for a Romanian reader.
  const locale = Object.getOwnPropertyDescriptor(i18n, 'locale')
  beforeAll(() => {
    Object.defineProperty(i18n, 'locale', { value: 'ro', configurable: true })
  })
  afterAll(() => {
    if (locale) Object.defineProperty(i18n, 'locale', locale)
  })

  beforeEach(() => {
    fetchEntityAnalyticsMock.mockReset()
  })

  it('lists the seven members by spending, with each one’s share of the group', async () => {
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: BUCHAREST.map(([cui, , total]) => node(cui, total)) })

    renderMembers(BUCHAREST.map(([cui, name]) => identity(cui, name)))

    expect(await screen.findByText('43,3%')).toBeInTheDocument()
    const rows = rowsOf()
    expect(rows).toHaveLength(7)
    expect(rows[0]).toHaveTextContent('Municipiul Bucuresti')
    expect(rows[0]).toHaveTextContent('43,3%')
    expect(within(rows[0] as HTMLElement).getByRole('link')).toHaveAttribute('href', expect.stringContaining('/entities/4267117?'))
  })

  it('links each member to its page with the group’s period, report kind and measure', async () => {
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: BUCHAREST.map(([cui, , total]) => node(cui, total)) })

    renderMembers(BUCHAREST.map(([cui, name]) => identity(cui, name)))

    await screen.findByText('43,3%')
    const href = within(rowsOf()[0] as HTMLElement).getByRole('link').getAttribute('href') ?? ''
    const search = new URLSearchParams(href.split('?')[1])
    expect(Object.fromEntries(search)).toEqual({ year: '2025', period: 'YEAR', report_type: 'PRINCIPAL_AGGREGATED', normalization: 'total' })
  })

  it('shows the first eight of fourteen, and all after a click', async () => {
    const identities = Array.from({ length: 14 }, (_, index) => identity(String(4_000_001 + index), `PRIMARIA ${String(index + 1)}`))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: identities.map((entry, index) => node(entry.cui, 1_000_000 * (index + 1))) })

    renderMembers(identities)

    await screen.findAllByText(/%$/u)
    expect(rowsOf()).toHaveLength(8)
    await userEvent.click(screen.getByRole('button', { name: 'Arată toate cele 14 instituții' }))
    expect(rowsOf()).toHaveLength(14)
  })

  it('moves focus to the first row it shows when opened by keyboard, and back to the button when closed', async () => {
    const identities = Array.from({ length: 14 }, (_, index) => identity(String(4_000_001 + index), `PRIMARIA ${String(index + 1)}`))
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: identities.map((entry, index) => node(entry.cui, 1_000_000 * (index + 1))) })
    renderMembers(identities)
    await screen.findAllByText(/%$/u)

    const expander = screen.getByRole('button', { name: 'Arată toate cele 14 instituții' })
    expander.focus()
    await userEvent.keyboard('{Enter}')

    expect(rowsOf()).toHaveLength(14)
    // The ninth row by spending is the first one the list did not show.
    expect(document.activeElement).toBe(within(rowsOf()[8] as HTMLElement).getByRole('link'))

    await userEvent.click(screen.getByRole('button', { name: 'Arată mai puține' }))
    expect(rowsOf()).toHaveLength(8)
    const button = screen.getByRole('button', { name: 'Arată toate cele 14 instituții' })
    expect(document.activeElement).toBe(button)
    // Scrolled into view clear of the fixed compact header and the phone's bottom bar (jsdom has no layout: the margin is the contract).
    expect(button).toHaveClass('scroll-my-24')
  })

  it('lists a member with no report of the kind last, marked, with its population unknown rather than none', async () => {
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [node('4267117', 900)] })

    renderMembers([identity('4267117', 'MUNICIPIUL BUCURESTI'), identity('4316422', 'SECTORUL 3')])

    expect(await screen.findByText('fără raport de acest tip')).toBeInTheDocument()
    const rows = rowsOf()
    expect(rows[0]).toHaveTextContent('Municipiul Bucuresti')
    expect(rows[0]).toHaveTextContent('300.000 locuitori')
    expect(rows[1]).toHaveTextContent('Sectorul 3')
    expect(rows[1]).toHaveTextContent('fără raport de acest tip')
    // The sector has inhabitants; with no row of amounts the page does not know them, so it says nothing of them.
    expect(rows[1]).not.toHaveTextContent('fără populație proprie')
    expect(rows[1]).not.toHaveTextContent('locuitori')
  })

  it('keeps a member with no population of its own per inhabitant, with its share and no claim that it has no report', async () => {
    // As the API answers: asked per inhabitant, it returns only the bodies with inhabitants.
    const hospital = { entity_cui: '4547117', population: null, amount: 250_000_000, total_amount: 250_000_000, per_capita_amount: null }
    fetchEntityAnalyticsMock.mockImplementation(({ filter }: { readonly filter: { readonly normalization: string } }) =>
      Promise.resolve({ nodes: filter.normalization === 'per_capita' ? [{ ...node('4305857', 750_000_000), amount: 2_500 }] : [node('4305857', 750_000_000), hospital] }),
    )

    renderMembers([identity('4305857', 'MUNICIPIUL CLUJ-NAPOCA'), identity('4547117', 'SPITALUL CLINIC MUNICIPAL')], undefined, 'per_capita')

    expect(await screen.findByText('75%')).toBeInTheDocument()
    const rows = rowsOf()
    expect(rows[0]).toHaveTextContent(/2,5 mii RON\/(?:locuitor|capita)/u)
    expect(rows[1]).toHaveTextContent('fără sumă pe locuitor')
    expect(rows[1]).toHaveTextContent('25%')
    expect(rows[1]).not.toHaveTextContent('fără raport de acest tip')
    expect(within(rows[1] as HTMLElement).getByRole('link')).toHaveAttribute('href', expect.stringContaining('normalization=per_capita'))
  })

  it('sums the shares over the members’ rows only', async () => {
    // A row for a code that is no member (the API summed it) must not shrink the members' shares.
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [node('4267117', 2_000), node('999999991', 3_000), node('4316422', 1_000)] })

    renderMembers([identity('4267117', 'MUNICIPIUL BUCURESTI'), identity('4316422', 'SECTORUL 3')])

    await screen.findAllByText(/%$/u)
    expect(rowsOf()).toHaveLength(2)
    expect(rowsOf()[0]).toHaveTextContent('66,7%')
    expect(rowsOf()[1]).toHaveTextContent('33,3%')
  })

  it('shows no amount and no share for a member whose total is unknown, and leaves it out of the shares', async () => {
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [node('4267117', 2_000), { ...node('4316422', 0), amount: null, total_amount: null }, node('4505359', 1_000)] })

    renderMembers([identity('4267117', 'MUNICIPIUL BUCURESTI'), identity('4316422', 'SECTORUL 3'), identity('4505359', 'SECTORUL 1')])

    await screen.findAllByText(/%$/u)
    const rows = rowsOf()
    expect(rows[0]).toHaveTextContent('66,7%')
    expect(rows[1]).toHaveTextContent('33,3%')
    // Known first, by spending; the unknown one after them, with its name and population only.
    expect(rows[2]).toHaveTextContent('Sectorul 3')
    expect(rows[2]).not.toHaveTextContent('%')
    expect(rows[2]).not.toHaveTextContent('RON')
    expect(rows[2]).not.toHaveTextContent('fără raport de acest tip')
  })

  it('asks for a row per member, up to the cap', async () => {
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderMembers(BUCHAREST.map(([cui, name]) => identity(cui, name)))

    await vi.waitFor(() => expect(fetchEntityAnalyticsMock).toHaveBeenCalledWith(expect.objectContaining({ limit: 100 })))
  })

  it('keeps the names when the amounts fail, with a retry', async () => {
    fetchEntityAnalyticsMock.mockRejectedValue(new Error('API down'))

    renderMembers(BUCHAREST.map(([cui, name]) => identity(cui, name)))

    expect(await screen.findByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument()
    expect(rowsOf()).toHaveLength(7)
  })

  it('puts the action it is given at the end of the heading’s row', () => {
    fetchEntityAnalyticsMock.mockResolvedValue({ nodes: [] })

    renderMembers([identity('4267117', 'MUNICIPIUL BUCURESTI'), identity('4316422', 'SECTORUL 3')], <button type="button">Acțiune</button>)

    const row = screen.getByText('Instituțiile din grup').parentElement as HTMLElement
    expect(row).toHaveTextContent('2 instituții')
    expect(row.lastElementChild).toBe(screen.getByRole('button', { name: 'Acțiune' }))
  })
})
