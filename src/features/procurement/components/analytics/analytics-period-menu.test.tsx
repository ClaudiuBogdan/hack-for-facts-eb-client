import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnalyticsCutoff } from '../../api/procurement-analytics-api'
import type { Answer } from '../../hooks/use-procurement-analytics'
import { periodParam, queryOf, type Query } from '../../lib/analytics-model'
import { PeriodMenu } from './analytics-period-menu'

/** The analytics period menu (owner, 30 November 2026: the national budget's analysis's): what each cell asks. Months read in the test environment's number locale (English). */

afterEach(cleanup)

const cutoffAt = (month: string): AnalyticsCutoff => ({ direct: month, contract: month, builds: { direct: '13', contract: '13' }, build: '13' })
const answerWith = (cutoff: AnalyticsCutoff | null) => ({ cutoff, period: null }) as unknown as Answer

function openMenu(search: Record<string, string>, cutoff: AnalyticsCutoff | null) {
  const onChange = vi.fn<(query: Query) => void>()
  const onFilters = vi.fn()
  const menu = (next: Record<string, string>, nextCutoff: AnalyticsCutoff | null) => (
    <PeriodMenu query={queryOf(next)} answer={answerWith(nextCutoff)} onChange={onChange} onFilters={onFilters} triggerClassName="" label="Perioada" />
  )
  const { rerender } = render(menu(search, cutoff))
  fireEvent.click(screen.getByRole('button', { name: 'Perioada' }))
  const asked = () => periodParam(onChange.mock.lastCall?.[0].period ?? { kind: 'recent' })
  return { onChange, onFilters, asked, update: (next: Record<string, string>, nextCutoff: AnalyticsCutoff | null) => rerender(menu(next, nextCutoff)) }
}

describe('the analytics period menu', () => {
  it('asks a quarter as its three months, and a month alone or from 1 January', () => {
    const { asked } = openMenu({ tip: 'directe' }, cutoffAt('2026-10'))
    fireEvent.click(screen.getByRole('radio', { name: 'Trimestru' }))
    fireEvent.click(screen.getByRole('button', { name: /April 2026 – June 2026/u }))
    expect(asked()).toBe('2026-04..2026-06')

    fireEvent.click(screen.getByRole('button', { name: 'Perioada' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Lună' }))
    fireEvent.click(screen.getByRole('button', { name: 'Doar luna' }))
    fireEvent.click(screen.getByRole('button', { name: 'March 2026' }))
    expect(asked()).toBe('2026-03..2026-03')

    fireEvent.click(screen.getByRole('button', { name: 'Perioada' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Lună' }))
    fireEvent.click(screen.getByRole('button', { name: 'De la 1 ianuarie' }))
    fireEvent.click(screen.getByRole('button', { name: /January 2026 – August 2026/u }))
    expect(asked()).toBe('2026-01..2026-08')
  })

  it('starts the contracts and frameworks tabs at the API’s floor year, the direct purchases at 2019 (owner, 1 December 2026)', () => {
    const floored = (floor: string | null): AnalyticsCutoff => ({ ...cutoffAt('2026-10'), contractFloor: floor })
    for (const tip of ['contracte', 'acorduri']) {
      const { asked } = openMenu({ tip }, floored('2018-01-01'))
      fireEvent.click(screen.getByRole('button', { name: '2018' }))
      expect(asked()).toBe('2018')
      cleanup()
    }
    openMenu({ tip: 'directe' }, floored('2018-01-01'))
    expect(screen.getByRole('button', { name: '2019' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '2018' })).toBeNull()
    cleanup()
    // A floor after 2019, or none read, keeps 2019.
    openMenu({ tip: 'contracte' }, floored('2021-01-01'))
    expect(screen.queryByRole('button', { name: '2018' })).toBeNull()
    expect(screen.getByRole('button', { name: '2019' })).toBeInTheDocument()
  })

  it('dims what runs past the data, and says the data’s own year is partial', () => {
    openMenu({ tip: 'directe' }, cutoffAt('2026-10'))
    expect(screen.getByRole('button', { name: '2026, până în October' })).toBeEnabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Trimestru' }))
    expect(screen.getByRole('button', { name: /July 2026 – September 2026/u })).toBeEnabled()
    expect(screen.getByRole('button', { name: /October 2026 – December 2026/u })).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Lună' }))
    fireEvent.click(screen.getByRole('button', { name: 'Doar luna' }))
    expect(screen.getByRole('button', { name: 'October 2026' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'November 2026' })).toBeDisabled()
  })

  it('offers only the last twelve months until the data’s last month is read', () => {
    const { asked } = openMenu({ tip: 'directe', perioada: '2024' }, null)
    expect(screen.queryByRole('button', { name: '2025' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Lună' }))
    expect(screen.queryByRole('button', { name: /January/u })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'An' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ultimele 12 luni' }))
    expect(asked()).toBeUndefined()
  })

  it('opens the months on the data’s last year once its last month is read, and on a period changed under it', () => {
    const { update } = openMenu({ tip: 'directe' }, null)
    fireEvent.click(screen.getByRole('radio', { name: 'Lună' }))
    update({ tip: 'directe' }, cutoffAt('2026-10'))
    expect(screen.getByText('2026')).toBeInTheDocument()
    // Back, while the menu is open: it opens on the period now asked, the trigger kept.
    const trigger = screen.getByRole('button', { name: 'Perioada' })
    update({ tip: 'directe', perioada: '2016' }, cutoffAt('2026-10'))
    expect(screen.getByRole('button', { name: 'Perioada' })).toBe(trigger)
    expect(screen.getByRole('radio', { name: 'An' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: '2016' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Trimestru' }))
    expect(screen.getByText('2016')).toBeInTheDocument()
  })

  it('marks the period asked, and opens on its step', () => {
    openMenu({ tip: 'directe', perioada: '2026-05..2026-05' }, cutoffAt('2026-10'))
    expect(screen.getByRole('radio', { name: 'Lună' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'May 2026' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'June 2026' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('hands any other run of months to the filter panel, giving the focus to the period’s button first', async () => {
    const { onFilters } = openMenu({ tip: 'directe' }, cutoffAt('2026-10'))
    fireEvent.click(screen.getByRole('button', { name: 'Alte luni, în Filtre' }))
    await vi.waitFor(() => expect(onFilters).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: 'Perioada' })).toHaveFocus()
  })
})
