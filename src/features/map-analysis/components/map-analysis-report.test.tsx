import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { createDefaultAnalysisReportSettings, type AnalysisReportSettings } from '@/schemas/advanced-map-analytics'
import type { MapAnalysisInput } from '../model/input'
import { buildReportVector } from '../model/report-model'
import { reportInput } from './__fixtures__/report-input'
import { MapAnalysisReport, type MapAnalysisReader, type MapAnalysisShowTarget } from './map-analysis-report'

/** The report under a host that keeps the reader's choices, as the editor and the public page do. */
function Host({
  input,
  settings,
  initial,
  onChange,
  onShowOnMap,
}: Readonly<{
  input: MapAnalysisInput
  settings: AnalysisReportSettings
  initial: MapAnalysisReader
  onChange: (next: Partial<MapAnalysisReader>) => void
  onShowOnMap: (target: MapAnalysisShowTarget) => void
}>) {
  const [reader, setReader] = useState<MapAnalysisReader>(initial)
  return (
    <MapAnalysisReport
      input={input}
      settings={settings}
      reader={reader}
      onReaderChange={(next) => {
        onChange(next)
        setReader((previous) => ({ ...previous, ...next }))
      }}
      onShowOnMap={onShowOnMap}
    />
  )
}

function renderReport({
  input = reportInput(),
  settings = createDefaultAnalysisReportSettings(),
  reader = {},
}: { input?: MapAnalysisInput; settings?: AnalysisReportSettings; reader?: MapAnalysisReader } = {}) {
  const onChange = vi.fn()
  const onShowOnMap = vi.fn()
  const view = render(<Host input={input} settings={settings} initial={reader} onChange={onChange} onShowOnMap={onShowOnMap} />)
  return { ...view, onChange, onShowOnMap, user: userEvent.setup() }
}

const section = (name: string) => screen.getByRole('region', { name })
const headline = () => document.querySelector('[data-unusual-headline]')?.textContent

/** A touch screen, where the series pickers are the phone's own selects. Returns the restore. */
function withCoarsePointer(): () => void {
  const spy = vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: query === '(pointer: coarse)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as unknown as MediaQueryList,
  )
  return () => spy.mockRestore()
}

describe('MapAnalysisReport: the head', () => {
  it('opens on the fullest series when the map’s active one has only 4 values, and says what it covers', () => {
    renderReport()
    expect(screen.getByRole('heading', { level: 2, name: 'Analysis: Cheltuieli' })).toBeInTheDocument()
    expect(document.querySelector('[data-report-meta]')?.textContent).toBe('2025 · RON · 40 of 40 UATs have data')
    expect(screen.getByText('Sursa: test')).toBeInTheDocument()
    expect(screen.getByText("The map's filters do not apply to the analysis.")).toBeInTheDocument()
  })

  it('shows only the sections the author left on', () => {
    renderReport({ settings: { ...createDefaultAnalysisReportSettings(), sections: { distribution: true, unusual: false, groups: false, relations: true } } })
    expect(screen.getByRole('heading', { name: 'Distribution' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Unusual values' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Groups' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Relations' })).toBeInTheDocument()
  })
})

describe('MapAnalysisReport: few values (a grouped series of 4)', () => {
  it('lists every value instead of a histogram, applies no unusual rule, and says why the relation cannot be drawn', () => {
    renderReport({ reader: { seriesId: 'expenses-metro' } })
    const distribution = section('Distribution')
    expect(within(distribution).getByText('There are only 4 groups: too few for a histogram.')).toBeInTheDocument()
    expect(within(within(distribution).getByRole('list', { name: 'Every value of the series' })).getAllByRole('listitem')).toHaveLength(4)
    expect(within(distribution).queryByRole('listbox')).toBeNull()

    const unusual = section('Unusual values')
    expect(within(unusual).getByText('There are only 4 groups. The rule needs at least 8 to tell what is unusual.')).toBeInTheDocument()
    expect(within(unusual).queryByRole('radio')).toBeNull()
    expect(within(unusual).queryByRole('button', { name: 'How we choose' })).toBeNull()

    expect(within(section('Relations')).getByText('They cannot be compared: “Cheltuieli pe zone” has one value per group, and “Populație” one per UAT.')).toBeInTheDocument()
    // The groups' members still read on their own series' axis.
    expect(within(section('Groups')).getByRole('table', { name: "The map's groups" })).toBeInTheDocument()
  })
})

describe('MapAnalysisReport: the unusual rule', () => {
  it('opens on „Doar extremele” (k = 3) and changes k and the true count with each preset', async () => {
    const { user, onChange } = renderReport()
    const unusual = section('Unusual values')
    expect(within(unusual).getByRole('radio', { name: 'Extremes only' })).toHaveAttribute('aria-checked', 'true')
    expect(headline()).toBe('1 unusual UAT: 1 far above, 0 far below.')

    await user.click(within(unusual).getByRole('radio', { name: 'Wide' }))
    expect(onChange).toHaveBeenLastCalledWith({ k: 1.5 })
    expect(headline()).toBe('3 unusual UATs: 3 far above, 0 far below.')

    await user.click(within(unusual).getByRole('radio', { name: 'Moderate' }))
    expect(onChange).toHaveBeenLastCalledWith({ k: 2 })
    expect(headline()).toBe('2 unusual UATs: 2 far above, 0 far below.')
    expect(within(within(unusual).getByRole('table', { name: 'The unusual values, the farthest first' })).getAllByRole('row')).toHaveLength(1 + 2)
  })

  it('says the rule in „Cum alegem”, with the count each preset gives on this series', async () => {
    const { user } = renderReport()
    await user.click(within(section('Unusual values')).getByRole('button', { name: 'How we choose' }))
    const popover = await screen.findByRole('dialog')
    expect(within(popover).getByText(/by more than 3 times the width of that half/u)).toBeInTheDocument()
    expect(within(popover).getByText('The distances are measured on the values as they are.')).toBeInTheDocument()
    const counts = [...popover.querySelectorAll('dl > div')].map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent])
    expect(counts).toEqual([
      ['Wide (k = 1.5)', '3 UATs'],
      ['Moderate (k = 2)', '2 UATs'],
      ['Extremes only (k = 3)', '1 UAT'],
    ])
  })

  it('takes 2,5 in „Altul…” and rejects 9', async () => {
    const { user, onChange } = renderReport()
    const unusual = section('Unusual values')
    await user.click(within(unusual).getByRole('radio', { name: 'Other…' }))
    const field = within(unusual).getByRole('textbox', { name: 'k, from 1 to 6' })
    expect(field).toHaveValue('3')

    await user.clear(field)
    await user.type(field, '2,5{Enter}')
    expect(onChange).toHaveBeenLastCalledWith({ k: 2.5 })
    expect(headline()).toBe('2 unusual UATs: 2 far above, 0 far below.')
    expect(within(unusual).getByRole('radio', { name: 'Other…' })).toHaveAttribute('aria-checked', 'true')

    const calls = onChange.mock.calls.length
    await user.clear(field)
    await user.type(field, '9{Enter}')
    expect(onChange).toHaveBeenCalledTimes(calls)
    expect(within(unusual).getByRole('alert')).toHaveTextContent('Choose a number from 1 to 6, in steps of 0.5.')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(headline()).toBe('2 unusual UATs: 2 far above, 0 far below.')

    // Between the steps is no k either.
    await user.clear(field)
    await user.type(field, '2.3{Enter}')
    expect(onChange).toHaveBeenCalledTimes(calls)
  })

  it('applies and shows an author’s off-step k at the nearest half', () => {
    renderReport({ settings: { ...createDefaultAnalysisReportSettings(), unusualK: 2.3 } })
    const unusual = section('Unusual values')
    expect(within(unusual).getByRole('radio', { name: 'Other…' })).toHaveAttribute('aria-checked', 'true')
    expect(within(unusual).getByRole('textbox', { name: 'k, from 1 to 6' })).toHaveValue('2.5')
    expect(headline()).toBe('2 unusual UATs: 2 far above, 0 far below.')
  })

  it('lists 10 unusual places, then all of them behind „Arată toate (n)”', async () => {
    // 60 ordinary values and 12 far above them.
    const keys = Array.from({ length: 72 }, (_, index) => String(2001 + index))
    const values = [...Array.from({ length: 60 }, (_, index) => 100 + index), ...Array.from({ length: 12 }, (_, index) => 1000 + index)]
    const input = reportInput()
    const vectors = new Map(input.vectors)
    vectors.set('expenses', buildReportVector(new Map(keys.map((key, index) => [key, String(values[index])]))))
    const { user } = renderReport({ input: { ...input, vectors }, reader: { k: 1.5 } })
    const unusual = section('Unusual values')
    const list = () => within(unusual).getByRole('table', { name: 'The unusual values, the farthest first' })
    expect(headline()).toBe('12 unusual UATs: 12 far above, 0 far below.')
    expect(within(list()).getAllByRole('row')).toHaveLength(1 + 10)
    await user.click(within(unusual).getByRole('button', { name: 'Show all (12)' }))
    expect(within(list()).getAllByRole('row')).toHaveLength(1 + 12)
    expect(within(unusual).getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('points a money total at its relation to population, and every row at the map on the analysed series', async () => {
    const { user, onShowOnMap } = renderReport({ reader: { k: 1.5 } })
    const unusual = section('Unusual values')
    expect(within(unusual).getByText('Large values often follow the size of the place.')).toBeInTheDocument()
    expect(within(unusual).getByRole('button', { name: 'See below which places stand out against the population' })).toBeInTheDocument()
    const list = within(unusual).getByRole('table', { name: 'The unusual values, the farthest first' })
    // The farthest first: 250, the 40th place.
    expect(within(list).getAllByRole('row')[1]).toHaveTextContent('Localitatea 40')
    await user.click(within(list).getByRole('button', { name: 'Show on the map: Localitatea 40' }))
    expect(onShowOnMap).toHaveBeenCalledWith({ kind: 'place', seriesId: 'expenses', key: '1040' })
  })

  it('points a money total at its per-inhabitant series when the map has one', async () => {
    const input = reportInput()
    const perCapita = { ...input.series[1]!, id: 'per-capita', label: 'Cheltuieli pe locuitor', unit: 'RON/capita', definition: { ...input.series[1]!.definition, id: 'per-capita', filter: { normalization: 'per_capita' } } as unknown as (typeof input.series)[number]['definition'] }
    const { user, onChange } = renderReport({ input: { ...input, series: [...input.series, perCapita] }, reader: { seriesId: 'expenses', k: 1.5 } })
    await user.click(within(section('Unusual values')).getByRole('button', { name: 'See the per-inhabitant series: Cheltuieli pe locuitor' }))
    expect(onChange).toHaveBeenLastCalledWith({ seriesId: 'per-capita' })
  })

  it('selects the preset a typed k equals', async () => {
    const { user } = renderReport()
    const unusual = section('Unusual values')
    await user.click(within(unusual).getByRole('radio', { name: 'Other…' }))
    const field = within(unusual).getByRole('textbox', { name: 'k, from 1 to 6' })
    await user.clear(field)
    await user.type(field, '2{Enter}')
    expect(within(unusual).getByRole('radio', { name: 'Moderate' })).toHaveAttribute('aria-checked', 'true')
    expect(within(unusual).queryByRole('textbox')).toBeNull()
    // The field is gone: the focus is on the preset it applied, not lost to the page.
    expect(within(unusual).getByRole('radio', { name: 'Moderate' })).toHaveFocus()
    // „Altul…” opened and applied as it stands is the preset it shows.
    await user.click(within(unusual).getByRole('radio', { name: 'Other…' }))
    await user.click(within(unusual).getByRole('button', { name: 'Apply' }))
    expect(within(unusual).getByRole('radio', { name: 'Moderate' })).toHaveAttribute('aria-checked', 'true')
  })

  it('lets go of a row pointed at from the keyboard when the focus leaves the list', () => {
    renderReport({ reader: { k: 1.5 } })
    const list = within(section('Unusual values')).getByRole('table', { name: 'The unusual values, the farthest first' })
    const pin = within(list).getByRole('button', { name: 'Show on the map: Localitatea 40' })
    const row = pin.closest('[role="row"]')!
    fireEvent.focus(pin)
    expect(row).toHaveClass('bg-muted/60')
    fireEvent.blur(pin, { relatedTarget: document.body })
    expect(row).not.toHaveClass('bg-muted/60')
  })

  it('keeps the list’s column heads for a screen reader on a phone', () => {
    renderReport({ reader: { k: 1.5 } })
    const list = within(section('Unusual values')).getByRole('table', { name: 'The unusual values, the farthest first' })
    const head = within(list).getAllByRole('row')[0]!
    expect(head).not.toHaveClass('hidden')
    expect(head).toHaveClass('sr-only')
  })
})

describe('MapAnalysisReport: links to the map', () => {
  it('sends a group pin as a group on the grouped series, and a member pin as a place on the places’ series', async () => {
    const { user, onShowOnMap } = renderReport()
    const groups = section('Groups')
    await user.click(within(groups).getByRole('button', { name: 'Show on the map: Zona north' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'group', seriesId: 'expenses-metro', key: 'north' })
    await user.click(within(groups).getByRole('button', { name: 'Zona north' }))
    await user.click(within(groups).getByRole('button', { name: 'Show on the map: Localitatea 1' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'place', seriesId: 'expenses', key: '1001' })
  })

  it('under a grouped series, sends its values as groups and its members as places of the source series', async () => {
    const { user, onShowOnMap } = renderReport({ reader: { seriesId: 'expenses-metro' } })
    const list = within(section('Distribution')).getByRole('list', { name: 'Every value of the series' })
    await user.click(within(list).getByRole('button', { name: 'Show on the map: Zona west' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'group', seriesId: 'expenses-metro', key: 'west' })
    const groups = section('Groups')
    await user.click(within(groups).getByRole('button', { name: 'Zona west' }))
    await user.click(within(groups).getByRole('button', { name: 'Show on the map: Localitatea 40' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'place', seriesId: 'expenses', key: '1040' })
  })

  it('falls back to the analysed series when no series shows the other kind', async () => {
    const input = reportInput()
    const { user, onShowOnMap } = renderReport({ input: { ...input, series: input.series.filter((entry) => entry.id !== 'expenses-metro') } })
    await user.click(within(section('Groups')).getByRole('button', { name: 'Show on the map: Zona north' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'group', seriesId: 'expenses', key: 'north' })
  })
})

describe('MapAnalysisReport: counts in words', () => {
  it('counts in lower-case nouns mid-sentence on a county map', () => {
    renderReport({ input: { ...reportInput(), placeKind: 'county' } })
    expect(within(section('Distribution')).getByText('How many counties have values in each range.')).toBeInTheDocument()
    expect(within(section('Distribution')).getByRole('listbox')).toHaveAccessibleName('Histogram: counties by range of values. The arrow keys change the range, Enter chooses it.')
  })
})

describe('MapAnalysisReport: alike values', () => {
  function withExpenses(values: readonly number[]) {
    const input = reportInput()
    const vectors = new Map(input.vectors)
    vectors.set('expenses', buildReportVector(new Map(values.map((value, index) => [String(4001 + index), String(value)]))))
    return { ...input, vectors }
  }

  it('counts what differs when half or more are alike, never „zero variance”, and offers no preset that changes nothing', () => {
    renderReport({ input: withExpenses([0, 0, 0, 0, 0, 0, 0, 5, 1000]), reader: { seriesId: 'expenses' } })
    expect(headline()).toMatch(/^At least half have the same value \(.+\)\. 2 UATs have another\.$/u)
    const unusual = section('Unusual values')
    expect(within(unusual).queryByRole('radio')).toBeNull()
    expect(within(unusual).getByRole('button', { name: 'How we choose' })).toBeInTheDocument()
    // A zero keeps the series off a logarithmic scale.
    expect(within(section('Distribution')).getByRole('radio', { name: 'Linear' })).toHaveAttribute('aria-checked', 'true')
  })

  it('agrees with a single differing value', () => {
    renderReport({ input: withExpenses([0, 0, 0, 0, 0, 0, 0, 0, 5]), reader: { seriesId: 'expenses' } })
    expect(headline()).toMatch(/^At least half have the same value \(.+\)\. 1 UAT has another\.$/u)
  })

  it('explains in „Cum alegem” that most values are alike, not how k widens the fences', async () => {
    const { user } = renderReport({ input: withExpenses([0, 0, 0, 0, 0, 0, 0, 5, 1000]), reader: { seriesId: 'expenses' } })
    await user.click(within(section('Unusual values')).getByRole('button', { name: 'How we choose' }))
    const popover = await screen.findByRole('dialog')
    expect(within(popover).getByText('At least half of the values are the same, so the rule lists every value that differs from them, whatever k.')).toBeInTheDocument()
    expect(within(popover).queryByText(/times the width of that half/u)).toBeNull()
    expect(within(popover).queryByText(/A smaller k finds more values/u)).toBeNull()
    expect(within(popover).getByText('The rule and the count do not change when you choose another scale for the chart.')).toBeInTheDocument()
  })

  it('says so in one sentence when every value is the same, with no chart and no controls', () => {
    renderReport({ input: withExpenses([5, 5, 5, 5, 5, 5, 5, 5]), reader: { seriesId: 'expenses' } })
    const distribution = section('Distribution')
    expect(within(distribution).getByText(/^All 8 UATs have the same value: .+\.$/u)).toBeInTheDocument()
    expect(within(distribution).queryByRole('listbox')).toBeNull()
    expect(within(distribution).queryByRole('radio')).toBeNull()
    const unusual = section('Unusual values')
    expect(within(unusual).getByText('All the values are equal: nothing stands out.')).toBeInTheDocument()
    expect(within(unusual).queryByRole('radio')).toBeNull()
    expect(within(unusual).queryByRole('button', { name: 'How we choose' })).toBeNull()
  })
})

describe('MapAnalysisReport: relations', () => {
  it('compares with population by default: ρ, its word, the pairs, and the places farthest from the trend', () => {
    renderReport()
    const relations = section('Relations')
    expect(within(relations).getByText('How “Cheltuieli” relates to “Populație”.')).toBeInTheDocument()
    expect(within(relations).getByText(/^Spearman ρ = /u)).toBeInTheDocument()
    expect(within(relations).getByText('very strong relationship')).toBeInTheDocument()
    expect(within(relations).getByText('40 UATs with values in both series')).toBeInTheDocument()
    expect(within(relations).getByRole('heading', { name: 'Far from the trend' })).toBeInTheDocument()
    expect(within(within(relations).getByRole('table', { name: 'The places farthest from the trend' })).getAllByRole('row')).toHaveLength(1 + 10)
  })
})

describe('MapAnalysisReport: distribution', () => {
  it('counts the zeros apart on a logarithmic scale, in their own column', () => {
    renderReport({ reader: { seriesId: 'with-zeros', scale: 'log' } })
    const distribution = section('Distribution')
    expect(within(distribution).getByText('3 UATs with the value 0: they have no place on a logarithmic scale, so they are counted apart, left of the axis.')).toBeInTheDocument()
    expect(within(distribution).getAllByRole('option')[0]).toHaveAttribute('aria-label', 'exactly 0: 3 UATs')
  })

  it('offers no logarithmic scale where no value is above zero', () => {
    const input = reportInput()
    const vectors = new Map(input.vectors)
    vectors.set('expenses', buildReportVector(new Map(Array.from({ length: 12 }, (_, index) => [String(3001 + index), String(-index - 1)]))))
    renderReport({ input: { ...input, vectors }, reader: { seriesId: 'expenses', scale: 'log' } })
    const distribution = section('Distribution')
    expect(within(distribution).getByRole('radio', { name: 'Logarithmic' })).toBeDisabled()
    expect(within(distribution).getByRole('radio', { name: 'Linear' })).toHaveAttribute('aria-checked', 'true')
  })

  it('has the bin table as the histogram’s equivalent, and a list for every other chart', async () => {
    const { user, container } = renderReport()
    const distribution = section('Distribution')
    const bars = within(distribution).getAllByRole('option')
    await user.click(within(distribution).getByRole('button', { name: 'Table' }))
    const table = within(distribution).getByRole('table', { name: "The histogram's ranges" })
    expect(within(table).getAllByRole('row')).toHaveLength(1 + bars.length)

    expect(within(section('Unusual values')).getByRole('table', { name: 'The unusual values, the farthest first' })).toBeInTheDocument()
    expect(within(section('Groups')).getByRole('table', { name: "The map's groups" })).toBeInTheDocument()
    expect(within(section('Relations')).getByRole('table', { name: 'The places farthest from the trend' })).toBeInTheDocument()
    // The dot charts say nothing to assistive tech: their lists do.
    for (const chart of container.querySelectorAll('[data-chart] svg, [data-chart] canvas')) expect(chart).toHaveAttribute('aria-hidden', 'true')
  })

  it('reads out only the count line when a bar is chosen', () => {
    renderReport()
    const distribution = section('Distribution')
    const bars = within(distribution).getByRole('listbox')
    fireEvent.keyDown(bars, { key: 'End' })
    fireEvent.keyDown(bars, { key: 'Enter' })
    const live = distribution.querySelector('[aria-live]')!
    expect(live.tagName).toBe('P')
    expect(within(live as HTMLElement).queryByRole('table')).toBeNull()
    // The chosen range's count and its bounds, nothing else.
    expect(live).toHaveTextContent(/^\d+ UATs? · \S/u)
  })

  it('drops a chosen bar when the reader switches series', async () => {
    const restore = withCoarsePointer()
    onTestFinished(restore)
    const { onChange } = renderReport()
    const distribution = section('Distribution')
    const bars = within(distribution).getByRole('listbox')
    fireEvent.keyDown(bars, { key: 'End' })
    fireEvent.keyDown(bars, { key: 'Enter' })
    expect(within(distribution).getByRole('button', { name: "Close the range's list" })).toBeInTheDocument()

    fireEvent.change(screen.getByRole('combobox', { name: 'The series analysed' }), { target: { value: 'population' } })
    expect(onChange).toHaveBeenLastCalledWith({ seriesId: 'population' })
    expect(screen.getByRole('heading', { level: 2, name: 'Analysis: Populație' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Close the range's list" })).toBeNull()
  })
})
