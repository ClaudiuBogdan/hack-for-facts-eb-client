import { Profiler, useState } from 'react'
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

/** The input with `keys` added to the map's places, so their values count (a value off the map is left out). */
function onMap(input: MapAnalysisInput, keys: readonly string[]): MapAnalysisInput {
  const uatMeta = new Map(input.uatMeta)
  keys.forEach((key, index) => uatMeta.set(key, { name: `Loc ${key}`, county: index % 2 === 0 ? 'Cluj' : 'Arad' }))
  return { ...input, uatMeta }
}
const headline = () => document.querySelector('[data-unusual-headline]')?.textContent

/**
 * A touch screen, where the series pickers are the phone's own selects. Returns the restore, which puts back the setup's
 * own `matchMedia` untouched (a spy's restore would drop that mock's implementation for the tests after it).
 */
function withCoarsePointer(): () => void {
  const original = window.matchMedia
  const coarse = vi.fn(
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
  window.matchMedia = coarse
  return () => {
    window.matchMedia = original
  }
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
    const { user } = renderReport({ input: onMap({ ...input, vectors }, keys), reader: { k: 1.5 } })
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
    const keys = values.map((_, index) => String(4001 + index))
    vectors.set('expenses', buildReportVector(new Map(values.map((value, index) => [keys[index]!, String(value)]))))
    return onMap({ ...input, vectors }, keys)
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
    const keys = Array.from({ length: 12 }, (_, index) => String(3001 + index))
    vectors.set('expenses', buildReportVector(new Map(keys.map((key, index) => [key, String(-index - 1)]))))
    renderReport({ input: onMap({ ...input, vectors }, keys), reader: { seriesId: 'expenses', scale: 'log' } })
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

// The four maths audits of 8 Dec. Expected counts are by hand from the fixture's stated derivation, or numpy as noted.
describe('MapAnalysisReport: the maths audits', () => {
  const UNRELATED = Array.from({ length: 40 }, (_, index) => 1000 + ((index * 17) % 40) * 13)

  function withVector(id: string, keys: readonly string[], values: readonly number[], input = reportInput()): MapAnalysisInput {
    const vectors = new Map(input.vectors)
    vectors.set(id, buildReportVector(new Map(keys.map((key, index) => [key, String(values[index])]))))
    return { ...input, vectors }
  }

  it('gives no ρ from fewer than 8 pairs, and says why (ruling 3)', () => {
    const keys = ['1001', '1002', '1003', '1004', '1005']
    const input = withVector('population', keys, [10, 20, 30, 40, 50])
    renderReport({ input })
    const relations = section('Relations')
    expect(within(relations).queryByText(/^Spearman ρ = /u)).toBeNull()
    expect(within(relations).getByText('Too few places with values in both series to measure how they relate: it takes at least 8.')).toBeInTheDocument()
    expect(within(relations).getByText('5 UATs with values in both series')).toBeInTheDocument()
  })

  it('draws no trend and lists no place far from it when the word is „no visible relationship” (ruling 3)', () => {
    // ρ = −0.0206 for these 40 pairs (numpy on average ranks).
    renderReport({ input: withVector('population', reportInput().vectors.get('expenses')!.keys.slice().sort(), UNRELATED) })
    const relations = section('Relations')
    expect(within(relations).getByText(`Spearman ρ = −0.02`)).toBeInTheDocument()
    expect(within(relations).getByText('no visible relationship')).toBeInTheDocument()
    expect(within(relations).queryByRole('heading', { name: 'Far from the trend' })).toBeNull()
    expect(within(relations).getByText('No trend line: the two series show no visible relationship.')).toBeInTheDocument()
  })

  it('counts and analyses only the places on the map (ruling 7)', () => {
    // 40 places on the map plus a 41st code that is not: the head says 40 of 40, and its huge value is not unusual.
    const input = reportInput()
    const expenses = input.vectors.get('expenses')!
    const keys = [...expenses.keys, '9999']
    const values = [...expenses.values, 1_000_000]
    renderReport({ input: withVector('expenses', keys, values, input) })
    expect(document.querySelector('[data-report-meta]')?.textContent).toBe('2025 · RON · 40 of 40 UATs have data')
    expect(headline()).toBe('1 unusual UAT: 1 far above, 0 far below.')
  })

  it('reads the members of a grouped series from its source even when the map does not offer it (ruling 5)', async () => {
    const input = reportInput()
    const source = input.series.find((entry) => entry.id === 'expenses')!
    const vectors = new Map(input.vectors)
    vectors.delete('expenses')
    const { user } = renderReport({
      input: {
        ...input,
        series: input.series.filter((entry) => entry.id !== 'expenses'),
        vectors,
        groups: { ...input.groups!, member: { ...source, vector: input.vectors.get('expenses')! } },
      },
      reader: { seriesId: 'expenses-metro' },
    })
    const groups = section('Groups')
    expect(groups.querySelectorAll('[data-group-strip]')).toHaveLength(4)
    await user.click(within(groups).getByRole('button', { name: 'Zona west' }))
    // The west group's largest member is the 40th place, 250 RON.
    const member = within(groups).getByText('Localitatea 40').closest('li')!
    expect(member).toHaveTextContent(/RON/u)
    expect(member).toHaveTextContent(/250/u)
    expect(within(groups).queryByText('no data')).toBeNull()
  })

  it('heads a „first member” group value as such, with no partial mark (ruling 8)', () => {
    const input = reportInput()
    const series = input.series.map((entry) =>
      entry.id === 'expenses-metro' ? { ...entry, definition: { ...entry.definition, aggregation: 'first' } as unknown as typeof entry.definition } : entry,
    )
    const rows = input.groups!.rows.map((row) => ({ ...row, status: 'partial' as const, membersWithValue: 9 }))
    renderReport({ input: { ...input, series, groups: { ...input.groups!, rows } }, reader: { seriesId: 'expenses-metro' } })
    const groups = section('Groups')
    expect(within(groups).getByRole('columnheader', { name: 'First member' })).toBeInTheDocument()
    expect(groups.querySelector('.bg-status-partial-fg')).toBeNull()
  })

  // Round 2 of the maths fixes (the re-review of 8 Dec).
  it('marks a „first member” group whose first member has no value, as a sum’s partial group is marked (round 2, M-8, M-9)', () => {
    const input = reportInput()
    const series = input.series.map((entry) =>
      entry.id === 'expenses-metro' ? { ...entry, definition: { ...entry.definition, aggregation: 'first' } as unknown as typeof entry.definition } : entry,
    )
    const rows = input.groups!.rows.map((row, index) => ({ ...row, status: 'partial' as const, membersWithValue: 9, firstMemberMissing: index === 0 }))
    const first = renderReport({ input: { ...input, series, groups: { ...input.groups!, rows } }, reader: { seriesId: 'expenses-metro' } })
    const marks = section('Groups').querySelectorAll('.bg-status-partial-fg')
    expect(marks).toHaveLength(1)
    expect(within(section('Groups')).getByText('The first member has no value: another member’s value stands in.')).toBeInTheDocument()
    first.unmount()
    // A sum's partial group keeps its mark: the control for the test above.
    renderReport({ input: { ...input, groups: { ...input.groups!, rows: rows.map((row) => ({ ...row, firstMemberMissing: false })) } }, reader: { seriesId: 'expenses-metro' } })
    expect(section('Groups').querySelectorAll('.bg-status-partial-fg')).toHaveLength(4)
  })

  it('names no substitute in a „first member” group where no member has a value', () => {
    const input = reportInput()
    const series = input.series.map((entry) =>
      entry.id === 'expenses-metro' ? { ...entry, definition: { ...entry.definition, aggregation: 'first' } as unknown as typeof entry.definition } : entry,
    )
    const rows = input.groups!.rows.map((row, index) => (index === 0 ? { ...row, value: undefined, status: 'empty' as const, membersWithValue: 0, firstMemberMissing: true } : row))
    renderReport({ input: { ...input, series, groups: { ...input.groups!, rows } }, reader: { seriesId: 'expenses-metro' } })
    expect(section('Groups')).not.toHaveTextContent('another member’s value stands in')
    expect(section('Groups').querySelector('.bg-status-partial-fg')).toBeNull()
  })

  it('heads a per-inhabitant group value „Per inhabitant”, a percentage „Value”, a sum „Total” (ruling 8)', () => {
    const input = reportInput()
    const perCapitaSource = { ...input.series[1]!, unit: 'RON/capita', definition: { ...input.series[1]!.definition, filter: { normalization: 'per_capita' } } as unknown as (typeof input.series)[number]['definition'] }
    const { unmount } = renderReport({ input: { ...input, series: [input.series[0]!, perCapitaSource, ...input.series.slice(2)] }, reader: { seriesId: 'expenses-metro' } })
    expect(within(section('Groups')).getByRole('columnheader', { name: 'Per inhabitant' })).toBeInTheDocument()
    unmount()
    const percent = input.series.map((entry) => (entry.id === 'expenses' ? { ...entry, unit: '%' } : entry))
    const second = renderReport({ input: { ...input, series: percent }, reader: { seriesId: 'expenses' } })
    expect(within(section('Groups')).getByRole('columnheader', { name: 'Value' })).toBeInTheDocument()
    second.unmount()
    renderReport({ reader: { seriesId: 'expenses' } })
    expect(within(section('Groups')).getByRole('columnheader', { name: 'Total' })).toBeInTheDocument()
  })

  it('words the list of the alike state as its headline does (ruling 8)', () => {
    const keys = Array.from({ length: 9 }, (_, index) => String(4001 + index))
    renderReport({ input: onMap(withVector('expenses', keys, [0, 0, 0, 0, 0, 0, 0, 5, 1000]), keys), reader: { seriesId: 'expenses' } })
    const unusual = section('Unusual values')
    const list = within(unusual).getByRole('table', { name: 'The values that differ, the farthest first' })
    expect(within(list).getAllByText('higher')).toHaveLength(2)
    expect(within(unusual).queryByText('far above')).toBeNull()
  })

  it('counts the zeros of a skewed series apart from the rule, and says so (ruling 2)', () => {
    // „Investiții”: 3 zeros and 37 values from 10^(1 + 3·3/39) to 10^4, even on log10: the rule runs on their log10.
    renderReport({ reader: { seriesId: 'with-zeros' } })
    const unusual = section('Unusual values')
    expect(within(unusual).getByText('3 UATs with the value 0 are left out of the rule: it compares how many times larger the values are, which needs values above 0.')).toBeInTheDocument()
    expect(headline()).toBe('No unusual value: all the values above zero lie between the fences.')
  })

  it('names the shared value of the values above zero when the zeros are left out of an alike rule (ruling 2)', async () => {
    // 100 zeros, 12 × 1, 66 × 5 and 22 values 5·60^(i/22): the overall median is (0 + 1) / 2 = 0.5, but the rule runs on
    // the 100 values above zero, where 66 share 5 and 12 + 22 = 34 differ.
    const larger = Array.from({ length: 22 }, (_, index) => 5 * 60 ** ((index + 1) / 22))
    const values = [...Array.from({ length: 100 }, () => 0), ...Array.from({ length: 12 }, () => 1), ...Array.from({ length: 66 }, () => 5), ...larger]
    const keys = values.map((_, index) => String(5001 + index))
    const { user } = renderReport({ input: onMap(withVector('expenses', keys, values), keys), reader: { seriesId: 'expenses' } })
    expect(headline()).toMatch(/^At least half of the values above zero have the same value \(RON\s5\)\. 34 UATs have another\.$/u)
    await user.click(within(section('Unusual values')).getByRole('button', { name: 'How we choose' }))
    const popover = await screen.findByRole('dialog')
    expect(within(popover).getByText('At least half of the values above zero are the same, so the rule lists every value that differs from them, whatever k.')).toBeInTheDocument()
  })

  it('measures each value of the alike list against the shared value the headline names (round 2, M-7)', async () => {
    // Shared value 5: the value 1 is ×0,2 of it and lower; the largest, 5·60 = 300, is ×60 and higher.
    const larger = Array.from({ length: 22 }, (_, index) => 5 * 60 ** ((index + 1) / 22))
    const values = [...Array.from({ length: 100 }, () => 0), ...Array.from({ length: 12 }, () => 1), ...Array.from({ length: 66 }, () => 5), ...larger]
    const keys = values.map((_, index) => String(5001 + index))
    const { user } = renderReport({ input: onMap(withVector('expenses', keys, values), keys), reader: { seriesId: 'expenses' } })
    // The twelve 1s rank below fourteen of the larger values: the whole list holds them.
    await user.click(within(section('Unusual values')).getByRole('button', { name: 'Show all (34)' }))
    const list = within(section('Unusual values')).getByRole('table', { name: 'The values that differ, the farthest first' })
    expect(within(list).getAllByRole('columnheader').map((head) => head.textContent)).toContain('Against the shared value')
    const rows = within(list).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('×60')
    expect(rows[0]).toHaveTextContent('higher')
    const low = rows.find((row) => row.textContent?.includes('lower'))!
    expect(low).toHaveTextContent('×0.2')
  })

  it('says a flat „față de” series is why there is no ρ, not too few points (round 2, M-1)', () => {
    renderReport({ input: withVector('population', [...reportInput().vectors.get('expenses')!.keys].sort(), Array.from({ length: 40 }, () => 1000)) })
    const relations = section('Relations')
    expect(within(relations).queryByText(/^Spearman ρ = /u)).toBeNull()
    expect(within(relations).getByText('We cannot measure the relationship: “Populație” has the same value in every place.')).toBeInTheDocument()
    expect(within(relations).queryByText('Too few points for a trend.')).toBeNull()
  })

  it('calls a „față de” series the API refuses unavailable, not short of values', () => {
    renderReport({ input: { ...withVector('population', [], []), refusedSeriesIds: new Set(['population']) } })
    const relations = section('Relations')
    expect(within(relations).getByText('Serie indisponibilă')).toBeInTheDocument()
    expect(within(relations).queryByText(/Too few places/)).toBeNull()
  })

  it('lists no place far from a trend every point lies on (round 2, M-6)', () => {
    // Population = expenses × 20 exactly: ρ = 1 and every residual is 0 on the scales shown.
    const expenses = reportInput().vectors.get('expenses')!
    renderReport({ input: withVector('population', expenses.keys, [...expenses.values].map((value) => value * 20)) })
    const relations = section('Relations')
    expect(within(relations).getByText('very strong relationship')).toBeInTheDocument()
    expect(within(relations).queryByRole('heading', { name: 'Far from the trend' })).toBeNull()
    expect(within(relations).getByText('Every point lies on the trend.')).toBeInTheDocument()
  })

  it('gives ρ from 8 pairs, not from 7 (round 2, M-9)', () => {
    const keys = ['1001', '1002', '1003', '1004', '1005', '1006', '1007', '1008']
    const seven = renderReport({ input: withVector('population', keys.slice(0, 7), [10, 20, 30, 40, 50, 60, 70]) })
    expect(within(section('Relations')).queryByText(/^Spearman ρ = /u)).toBeNull()
    seven.unmount()
    renderReport({ input: withVector('population', keys, [10, 20, 30, 40, 50, 60, 70, 80]) })
    // Both rise with the key on these eight places: ρ = 1.
    expect(within(section('Relations')).getByText('Spearman ρ = 1')).toBeInTheDocument()
  })

  it('has no mean note when the mean is not above the median (round 2, M-9)', () => {
    // 10 values symmetric about 50: mean = median = 50, a linear series of no rate.
    const keys = Array.from({ length: 10 }, (_, index) => String(6001 + index))
    renderReport({ input: onMap(withVector('expenses', keys, [10, 20, 30, 40, 45, 55, 60, 70, 80, 90]), keys), reader: { seriesId: 'expenses' } })
    expect(within(section('Distribution')).queryByText('The mean is pulled up by the largest values.')).toBeNull()
  })

  it('keeps a county map’s values, keyed by the counties’ codes as its places are (ruling 7)', () => {
    const codes = ['AB', 'AR', 'AG', 'B', 'BC', 'BH', 'BN', 'BR', 'BT', 'BV']
    const input = reportInput()
    const uatMeta = new Map(codes.map((code) => [code, { name: `Județul ${code}`, county: '' }]))
    renderReport({ input: { ...withVector('expenses', codes, codes.map((_, index) => 100 + index), input), uatMeta, placeKind: 'county' }, reader: { seriesId: 'expenses' } })
    expect(document.querySelector('[data-report-meta]')?.textContent).toBe('2025 · RON · 10 of 10 counties have data')
  })

  it('labels the quartiles so they stay true with ties, and says what pulls the mean (ruling 8)', () => {
    renderReport({ reader: { seriesId: 'expenses' } })
    const distribution = section('Distribution')
    expect(within(distribution).getByText('Q1 · a quarter have at most')).toBeInTheDocument()
    expect(within(distribution).getByText('Q3 · a quarter have at least')).toBeInTheDocument()
    // Mean 4956 ÷ 40 = 123.9 against a median of 119.5: pulled up by the three large values.
    expect(within(distribution).getByText('The mean is pulled up by the largest values.')).toBeInTheDocument()
  })

  it('says a per-inhabitant mean is the plain mean of the places, not the whole’s (ruling 8)', () => {
    const input = reportInput()
    const perCapita = { ...input.series[1]!, id: 'per-capita', label: 'Cheltuieli pe locuitor', unit: 'RON/capita', definition: { ...input.series[1]!.definition, id: 'per-capita', filter: { normalization: 'per_capita' } } as unknown as (typeof input.series)[number]['definition'] }
    const vectors = new Map(input.vectors)
    vectors.set('per-capita', input.vectors.get('expenses')!)
    renderReport({ input: { ...input, series: [...input.series, perCapita], vectors }, reader: { seriesId: 'per-capita' } })
    expect(within(section('Distribution')).getByText('The mean is pulled up by the largest values. It is the plain mean across the UATs, not the value of all of them together.')).toBeInTheDocument()
  })

  it('names each bin with its lower edge in and its upper edge out, the last with both in (ruling 8)', () => {
    renderReport({ reader: { seriesId: 'expenses' } })
    const bars = within(section('Distribution')).getAllByRole('option')
    expect(bars[0]!.getAttribute('aria-label')).toMatch(/^from \S+ to under \S+ RON: /u)
    expect(bars[bars.length - 1]!.getAttribute('aria-label')).toMatch(/^from \S+ to \S+ RON, inclusive: /u)
  })
})

describe('MapAnalysisReport: the Astra review (r1)', () => {
  function withVector(id: string, keys: readonly string[], values: readonly number[], input = reportInput()): MapAnalysisInput {
    const vectors = new Map(input.vectors)
    vectors.set(id, buildReportVector(new Map(keys.map((key, index) => [key, String(values[index])]))))
    return { ...input, vectors }
  }

  it('keeps the zero column and the scale switch on a logarithmic scale when the values above zero are alike (Astra r1 3)', () => {
    const keys = Array.from({ length: 8 }, (_, index) => String(5001 + index))
    const input = onMap(withVector('expenses', keys, [0, 10, 10, 10, 10, 10, 10, 10]), keys)
    renderReport({ input, reader: { seriesId: 'expenses', scale: 'log' } })
    const distribution = section('Distribution')
    expect(within(distribution).queryByText(/have the same value/u)).toBeNull()
    expect(within(distribution).getByRole('radio', { name: 'Logarithmic' })).toHaveAttribute('aria-checked', 'true')
    expect(within(distribution).getByRole('radio', { name: 'Linear' })).toBeEnabled()
    const bars = within(distribution).getAllByRole('option')
    expect(bars[0]).toHaveAttribute('aria-label', 'exactly 0: 1 UAT')
    expect(bars[1]!.getAttribute('aria-label')).toMatch(/: 7 UATs$/u)
    expect(bars).toHaveLength(2)
  })

  it('sends a group pin on the analysed series when the grouped series shows another value than the row (Astra r1 4)', async () => {
    // The row shows the members' total; a grouped series made with „first member” would show one member's value.
    const input = reportInput()
    const series = input.series.map((entry) =>
      entry.id === 'expenses-metro' ? { ...entry, definition: { ...entry.definition, aggregation: 'first' } as unknown as typeof entry.definition } : entry,
    )
    const { user, onShowOnMap } = renderReport({ input: { ...input, series }, reader: { seriesId: 'expenses' } })
    await user.click(within(section('Groups')).getByRole('button', { name: 'Show on the map: Zona north' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'group', seriesId: 'expenses', key: 'north' })
  })

  it('sends a member pin on the analysed series when the members’ series is not one the map offers (Astra r1 5)', async () => {
    const input = reportInput()
    const source = input.series.find((entry) => entry.id === 'expenses')!
    const vectors = new Map(input.vectors)
    vectors.delete('expenses')
    const { user, onShowOnMap } = renderReport({
      input: { ...input, series: input.series.filter((entry) => entry.id !== 'expenses'), vectors, groups: { ...input.groups!, member: { ...source, vector: input.vectors.get('expenses')! } } },
      reader: { seriesId: 'expenses-metro' },
    })
    const groups = section('Groups')
    await user.click(within(groups).getByRole('button', { name: 'Zona west' }))
    await user.click(within(groups).getByRole('button', { name: 'Show on the map: Localitatea 40' }))
    expect(onShowOnMap).toHaveBeenLastCalledWith({ kind: 'place', seriesId: 'expenses-metro', key: '1040' })
  })

  it('claims no share of the map’s places when they could not be read, and leaves out no value (Astra r1 9)', () => {
    renderReport({ input: { ...reportInput(), uatMeta: new Map() }, reader: { seriesId: 'expenses' } })
    expect(document.querySelector('[data-report-meta]')?.textContent).toBe('2025 · RON · 40 of ? UATs have data')
    expect(headline()).toBe('1 unusual UAT: 1 far above, 0 far below.')
  })

  it('compares no group series with one of another group set, even with the same group ids (Astra r1 10)', () => {
    const input = reportInput()
    const metro = input.series.find((entry) => entry.id === 'expenses-metro')!
    const other = { ...metro, id: 'other-set', label: 'Alt set', groupWorkspaceId: 'ws-other', definition: { ...metro.definition, id: 'other-set' } }
    const series = [...input.series.map((entry) => (entry.id === 'expenses-metro' ? { ...entry, groupWorkspaceId: 'ws-metro' } : entry)), other]
    const vectors = new Map(input.vectors)
    const groupIds = ['north', 'south', 'east', 'west', 'g5', 'g6', 'g7', 'g8']
    vectors.set('expenses-metro', buildReportVector(new Map(groupIds.map((id, index) => [id, String(100 + index * 10)]))))
    vectors.set('other-set', buildReportVector(new Map(groupIds.map((id, index) => [id, String(5 + index)]))))
    renderReport({ input: { ...input, series, vectors }, reader: { seriesId: 'expenses-metro', versusId: 'other-set' } })
    const relations = section('Relations')
    expect(within(relations).queryByText(/^Spearman ρ = /u)).toBeNull()
    expect(within(relations).getByText('They cannot be compared: “Cheltuieli pe zone” and “Alt set” have one value per group, but of different group sets.')).toBeInTheDocument()
  })

  it('opens „față de” on a series of the same group set, not on one of another (Astra r1 10)', () => {
    const input = reportInput()
    const metro = input.series.find((entry) => entry.id === 'expenses-metro')!
    const other = { ...metro, id: 'other-set', label: 'Alt set', groupWorkspaceId: 'ws-other' }
    const series = [...input.series.map((entry) => (entry.id === 'expenses-metro' ? { ...entry, groupWorkspaceId: 'ws-metro' } : entry)), other]
    renderReport({ input: { ...input, series }, reader: { seriesId: 'expenses-metro' } })
    expect(within(section('Relations')).getByText('How “Cheltuieli pe zone” relates to “Populație”.')).toBeInTheDocument()
  })

  it('has a table of the paired places with both series’ values, for the keyboard (Astra r1 11)', async () => {
    const keys = ['1001', '1002', '1003']
    const { user } = renderReport({ input: withVector('population', keys, [1500, 2500, 3500]), reader: { seriesId: 'expenses' } })
    const relations = section('Relations')
    expect(within(relations).getByText('3 UATs with values in both series')).toBeInTheDocument()
    const toggle = within(relations).getByRole('button', { name: 'Table' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const table = within(relations).getByRole('table', { name: 'The places with values in both series' })
    expect(table.closest('[id]')?.id).toBe(toggle.getAttribute('aria-controls'))
    const heads = within(table).getAllByRole('columnheader').map((head) => head.textContent)
    expect(heads).toContain('Cheltuieli')
    expect(heads).toContain('Populație')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    // The largest value of the series analysed first; each row with both values and a link to the map.
    expect(rows[0]).toHaveTextContent('Localitatea 3')
    expect(rows[0]).toHaveTextContent(/RON\s*102/u)
    expect(rows[0]).toHaveTextContent(/3\.5k loc\./u)
    expect(within(rows[2]!).getByRole('button', { name: 'Show on the map: Localitatea 1' })).toBeInTheDocument()
  })

  it('keeps „Cum alegem” on the presets’ row when the „Altul…” field says its k is wrong (Task 7, 17)', async () => {
    const { user } = renderReport({ reader: { seriesId: 'expenses' } })
    const unusual = section('Unusual values')
    await user.click(within(unusual).getByRole('radio', { name: 'Other…' }))
    const field = within(unusual).getByRole('textbox', { name: 'k, from 1 to 6' })
    await user.clear(field)
    await user.type(field, '9{Enter}')
    expect(within(unusual).getByRole('alert')).toBeInTheDocument()
    // The controls' row centres its items: the alert under the presets makes their box taller, so the explainer starts
    // at the top, level with the presets, instead of sliding down to the box's middle.
    expect(within(unusual).getByRole('button', { name: 'How we choose' })).toHaveClass('self-start')
  })
})

describe('MapAnalysisReport: spread over tasks (Task 7, 13)', () => {
  it('mounted in the browser, draws Distribution first and each later section in a render of its own, in their order', () => {
    const commits: string[][] = []
    render(
      <Profiler id="report" onRender={() => commits.push([...document.querySelectorAll('[data-report-section]')].map((node) => node.getAttribute('data-report-section')!))}>
        <MapAnalysisReport input={reportInput()} settings={createDefaultAnalysisReportSettings()} reader={{ seriesId: 'expenses' }} onReaderChange={() => {}} onShowOnMap={() => {}} />
      </Profiler>,
    )
    expect(commits[0]).toEqual(['distribution'])
    expect(commits[commits.length - 1]).toEqual(['distribution', 'unusual', 'groups', 'relations'])
    const firstCommit = ['unusual', 'groups', 'relations'].map((id) => commits.findIndex((sections) => sections.includes(id)))
    expect(firstCommit[0]).toBeGreaterThan(0)
    expect(firstCommit[1]).toBeGreaterThan(firstCommit[0]!)
    expect(firstCommit[2]).toBeGreaterThan(firstCommit[1]!)
  })
})

describe('MapAnalysisReport: the Astra review (r2)', () => {
  function withExpenses(values: readonly number[]): MapAnalysisInput {
    const input = reportInput()
    const keys = values.map((_, index) => String(6001 + index))
    const vectors = new Map(input.vectors)
    vectors.set('expenses', buildReportVector(new Map(values.map((value, index) => [keys[index]!, String(value)]))))
    return onMap({ ...input, vectors }, keys)
  }

  it('draws a logarithmic Distribution of one zero and seven values at the top of the doubles (blocking)', () => {
    for (const top of [1e308, Number.MAX_VALUE]) {
      const { unmount } = renderReport({ input: withExpenses([0, ...Array.from({ length: 7 }, () => top)]), reader: { seriesId: 'expenses', scale: 'log' } })
      const bars = within(section('Distribution')).getAllByRole('option')
      expect(bars).toHaveLength(2)
      expect(bars[1]!.getAttribute('aria-label')).toMatch(/: 7 UATs$/u)
      unmount()
    }
  })

  it('offers no group pin the host cannot show, and still the members’ pins', async () => {
    const canShowOnMap = vi.fn((target: Pick<MapAnalysisShowTarget, 'kind' | 'seriesId'>) => target.kind === 'place')
    const view = render(
      <MapAnalysisReport input={reportInput()} settings={createDefaultAnalysisReportSettings()} reader={{ seriesId: 'expenses' }} onReaderChange={() => {}} onShowOnMap={() => {}} canShowOnMap={canShowOnMap} />,
    )
    const groups = section('Groups')
    expect(within(groups).queryByRole('button', { name: 'Show on the map: Zona north' })).toBeNull()
    await userEvent.setup().click(within(groups).getByRole('button', { name: 'Zona north' }))
    expect(within(groups).queryByRole('button', { name: 'Show the group on the map' })).toBeNull()
    expect(within(groups).getByRole('button', { name: 'Show on the map: Localitatea 1' })).toBeInTheDocument()
    expect(canShowOnMap).toHaveBeenCalledWith({ kind: 'group', seriesId: 'expenses-metro' })
    view.unmount()
  })

  it('offers no pin the host cannot show in any section, not only in Groups (re-review Minor 3)', async () => {
    // A grouped series analysed: its own values are groups, listed in Distribution; the host shows places only.
    const canShowOnMap = (target: Pick<MapAnalysisShowTarget, 'kind' | 'seriesId'>) => target.kind === 'place'
    render(
      <MapAnalysisReport input={reportInput()} settings={createDefaultAnalysisReportSettings()} reader={{ seriesId: 'expenses-metro' }} onReaderChange={() => {}} onShowOnMap={() => {}} canShowOnMap={canShowOnMap} />,
    )
    const list = within(section('Distribution')).getByRole('list', { name: 'Every value of the series' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    expect(within(list).queryAllByRole('button', { name: /^Show on the map/u })).toEqual([])
    const groups = section('Groups')
    await userEvent.setup().click(within(groups).getByRole('button', { name: 'Zona west' }))
    expect(within(groups).getByRole('button', { name: 'Show on the map: Localitatea 40' })).toBeInTheDocument()
  })

  it('offers no pin in the unusual and relations lists when the host cannot show the places either', () => {
    render(
      <MapAnalysisReport input={reportInput()} settings={createDefaultAnalysisReportSettings()} reader={{ seriesId: 'expenses', k: 1.5 }} onReaderChange={() => {}} onShowOnMap={() => {}} canShowOnMap={() => false} />,
    )
    expect(within(section('Unusual values')).getAllByRole('row').length).toBeGreaterThan(1)
    expect(within(section('Unusual values')).queryAllByRole('button', { name: /^Show on the map/u })).toEqual([])
    expect(within(section('Relations')).getByRole('table', { name: 'The places farthest from the trend' })).toBeInTheDocument()
    expect(within(section('Relations')).queryAllByRole('button', { name: /^Show on the map/u })).toEqual([])
  })

  it('offers the link to the population comparison only once Relations is there (nit)', () => {
    const seen: { readonly link: boolean; readonly relations: boolean }[] = []
    render(
      <Profiler
        id="report"
        onRender={() =>
          seen.push({
            link: screen.queryByRole('button', { name: 'See below which places stand out against the population' }) !== null,
            relations: document.querySelector('[data-report-section="relations"]') !== null,
          })
        }
      >
        <MapAnalysisReport input={reportInput()} settings={createDefaultAnalysisReportSettings()} reader={{ seriesId: 'expenses', k: 1.5 }} onReaderChange={() => {}} onShowOnMap={() => {}} />
      </Profiler>,
    )
    expect(seen.some((commit) => commit.link)).toBe(true)
    expect(seen.filter((commit) => commit.link && !commit.relations)).toEqual([])
  })
})
