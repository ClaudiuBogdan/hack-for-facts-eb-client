import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { oldPortalText } from '../../lib/home-format'
import { queryOf, resolvePeriod } from '../../lib/analytics-model'
import type { Answer } from '../../hooks/use-procurement-analytics'
import { AnalyticsFigures } from './analytics-head'
import { figuresOf } from './analytics-view'
import { YearsBand } from './analytics-years'

const CUTOFF = '2026-11'
/** An answer whose window holds 110 records and 200 lei, the window before it 200 records and 100 lei. */
function answerTo(search: Parameters<typeof queryOf>[0]): Answer {
  const query = queryOf(search)
  const points = [
    { bucket: '2018', count: 200, money: 100 },
    { bucket: '2019', count: 110, money: 200 },
    { bucket: '2020', count: 121, money: 300 },
  ]
  return {
    period: resolvePeriod(query.period, CUTOFF),
    cutoff: { direct: CUTOFF, contract: CUTOFF, contractFloor: '2018-01-01' },
    figures: { data: { now: { records: 110, money: 200 }, before: { records: 200, money: 100 } } },
    concentration: { data: null },
    years: { data: points, isError: false, retry: vi.fn() },
  } as unknown as Answer
}
const changes = (search: Parameters<typeof queryOf>[0]) => Object.fromEntries((figuresOf(queryOf(search), answerTo(search)) ?? []).map((figure) => [figure.key, figure.change]))

describe('the number of direct purchases beside SEAP’s old portal (owner, 25 December 2026)', () => {
  it('stands once under the figures for a window that holds January to March 2018, and for no other, nor for contracts', () => {
    const shown = (search: Parameters<typeof queryOf>[0]) => {
      const { unmount } = render(<AnalyticsFigures query={queryOf(search)} answer={answerTo(search)} />)
      const count = screen.queryAllByText(oldPortalText()).length
      unmount()
      return count
    }
    expect(shown({ tip: 'directe', perioada: '2018' })).toBe(1)
    expect(shown({ tip: 'directe', perioada: '2018-04..2018-12' })).toBe(0)
    expect(shown({ tip: 'directe', perioada: '2019' })).toBe(0)
    expect(shown({ tip: 'contracte', perioada: '2018' })).toBe(0)
  })

  it('leaves out 2019’s change in number against 2018, and keeps the money’s', () => {
    expect(changes({ tip: 'directe', perioada: '2019' })).toMatchObject({ records: null, money: '+100%' })
    expect(changes({ tip: 'directe', perioada: '2020' }).records).not.toBeNull()
  })

  it('stands under the years only while they show numbers, with no change from 2018 to 2019', () => {
    const band = (search: Parameters<typeof queryOf>[0]) => <YearsBand query={queryOf(search)} answer={answerTo(search)} onChange={vi.fn()} />
    const { rerender } = render(band({ tip: 'directe', perioada: '2020', masura: 'numar' }))
    expect(screen.getByText(oldPortalText())).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^2019: / }).getAttribute('aria-label')).not.toContain('față de 2018')
    expect(screen.getByRole('button', { name: /^2020: / }).getAttribute('aria-label')).toContain('față de 2019')

    rerender(band({ tip: 'directe', perioada: '2020', masura: 'lei' }))
    expect(screen.queryByText(oldPortalText())).toBeNull()
    expect(screen.getByRole('button', { name: /^2019: / }).getAttribute('aria-label')).toContain('față de 2018')
    // Pointing at 2018 gives its number, and the sentence with it.
    fireEvent.pointerEnter(screen.getByRole('button', { name: /^2018: / }), { pointerType: 'mouse' })
    expect(screen.getByText(oldPortalText())).toBeInTheDocument()
  })
})
