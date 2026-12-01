import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import racesFixture from '@/features/elections/analytics/lib/fixtures/local-2024-mayor-races.json'
import { countyRacesOf } from '@/features/elections/analytics/lib/races'
import fixture from '@/features/elections/analytics/lib/fixtures/local-2024-mandates.json'
import { countyMayorRacesResponseSchema, localMandatesResponseSchema } from '@/schemas/elections-results'
import { localMandatesOf } from '@/features/elections/analytics/lib/mandates'
import { AnalyticsBudgetHead, AnalyticsLegalShell } from './analize'

const { fetchLocalMandates, fetchCountyCouncil, fetchCountyMayorRaces } = vi.hoisted(() => ({
  fetchLocalMandates: vi.fn(),
  fetchCountyCouncil: vi.fn(),
  fetchCountyMayorRaces: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

vi.mock('@/features/elections/analytics/api/elections-analytics-api', () => ({ fetchLocalMandates, fetchCountyCouncil, fetchCountyMayorRaces }))
vi.mock('./data', () => ({ useElectionEvents: () => ({ data: [] }) }))

describe.each([
  ['budget', AnalyticsBudgetHead],
  ['legislation', AnalyticsLegalShell],
] as const)('Pagini mandate analysis, %s layout', (_name, Page) => {
  it('offers Bucharest and treats its missing June mandates as unavailable', async () => {
    fetchLocalMandates.mockResolvedValue(localMandatesOf(localMandatesResponseSchema.parse(fixture.mandates)))
    fetchCountyCouncil.mockResolvedValue({ first: null, second: null })
    render(<Page />, { queryClient: createTestQueryClient() })
    const picker = screen.getByRole('combobox', { name: 'Județul' })
    expect(await screen.findByRole('option', { name: 'București' })).toHaveValue('B')
    fireEvent.change(picker, { target: { value: 'B' } })
    expect(await screen.findByText('București: mandatele nu sunt încă în date.')).toBeInTheDocument()
    expect(fetchCountyCouncil).toHaveBeenCalledWith('B', expect.any(AbortSignal))
    expect(screen.queryByText('București nu e încă în date')).not.toBeInTheDocument()
  })

  it('opens the county races and reads all six Bucharest sector contests', async () => {
    fetchLocalMandates.mockResolvedValue(localMandatesOf(localMandatesResponseSchema.parse(fixture.mandates)))
    fetchCountyMayorRaces.mockReset().mockResolvedValue(countyRacesOf([countyMayorRacesResponseSchema.parse(racesFixture.B)]))
    render(<Page />, { queryClient: createTestQueryClient() })
    fireEvent.click(screen.getByRole(_name === 'budget' ? 'button' : 'radio', { name: 'Curse' }))
    const picker = screen.getByRole('combobox', { name: 'Județul' })
    expect(picker).toHaveDisplayValue('Alege un județ')
    expect(fetchCountyMayorRaces).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('list', { name: 'Alege un județ' })).getByRole('button', { name: 'București' }))
    expect(picker).toHaveFocus()
    const count = await screen.findByText('Curse pentru primărie', { exact: true })
    expect(count.closest('dt')?.parentElement?.querySelector('dd')).toHaveTextContent('6')
    expect(fetchCountyMayorRaces).toHaveBeenCalledTimes(1)
    expect(fetchCountyMayorRaces).toHaveBeenCalledWith('B', 'ro:local:2024:2024-06-09', expect.any(AbortSignal))
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }))
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Copiază adresa întrebării' }))
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/alegeri/analize?tip=curse&dupa=diferente&judet=B'))
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
