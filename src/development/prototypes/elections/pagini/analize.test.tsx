import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen } from '@/test/test-utils'
import fixture from '@/features/elections/analytics/lib/fixtures/local-2024-mandates.json'
import { localMandatesResponseSchema } from '@/schemas/elections-results'
import { localMandatesOf } from '@/features/elections/analytics/lib/mandates'
import { AnalyticsBudgetHead, AnalyticsLegalShell } from './analize'

const { fetchLocalMandates, fetchCountyCouncil } = vi.hoisted(() => ({
  fetchLocalMandates: vi.fn(),
  fetchCountyCouncil: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

vi.mock('@/features/elections/analytics/api/elections-analytics-api', () => ({ fetchLocalMandates, fetchCountyCouncil }))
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
})
