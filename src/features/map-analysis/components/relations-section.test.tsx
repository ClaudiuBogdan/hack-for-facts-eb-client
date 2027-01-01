import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import * as format from '../stats/format'
import { EMPTY_VECTOR } from '../model/report-model'
import { summarize } from '../stats/stats'
import { reportInput } from './__fixtures__/report-input'
import { RelationsSection } from './relations-section'
import type { SeriesFacts } from './report-layout'

vi.mock('../stats/format', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../stats/format')>()
  return { ...actual, formatValue: vi.fn(actual.formatValue) }
})

const input = reportInput()
const series = input.series.find((entry) => entry.id === 'expenses')!
const population = input.series.find((entry) => entry.id === 'population')!
const vector = input.vectors.get('expenses')!
const facts: SeriesFacts = {
  series,
  vector,
  summary: summarize(vector.values)!,
  kind: 'uat',
  scale: 'linear',
  nameOf: (key) => ({ name: `Localitatea ${key}`, context: 'Cluj' }),
  onShow: () => {},
}

describe('RelationsSection', () => {
  it('formats the pairs’ table once: pointing at a row reformats no value (Astra r2)', () => {
    render(<RelationsSection facts={facts} versus={population} versusVector={input.vectors.get('population')!} isVersusRefused={false} options={[population]} width={640} onVersusChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Table' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show all (40)' }))
    const table = screen.getByRole('table', { name: 'The places with values in both series' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(40)
    const formatted = vi.mocked(format.formatValue)
    formatted.mockClear()
    fireEvent.mouseEnter(rows[5]!)
    fireEvent.mouseEnter(rows[6]!)
    expect(formatted).not.toHaveBeenCalled()
    expect(rows[6]).toHaveClass('bg-muted/60')
    expect(rows[5]).not.toHaveClass('bg-muted/60')
  })

  it('calls a comparison series the API refuses unavailable, and still offers the others', () => {
    render(<RelationsSection facts={facts} versus={population} versusVector={EMPTY_VECTOR} isVersusRefused options={[population]} width={640} onVersusChange={() => {}} />)
    expect(screen.getByText('Serie indisponibilă')).toBeInTheDocument()
    expect(screen.queryByText(/Too few places/)).toBeNull()
    expect(screen.getByRole('combobox', { name: 'The series you compare with' })).toBeInTheDocument()
  })
})
