import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { MapViewerSeries } from '../model/map-viewer-model'
import { MapViewerControls } from './map-viewer-controls'

const series = (id: string, label: string): MapViewerSeries => ({ id, label, unit: 'RON', definition: {} as MapViewerSeries['definition'] })
const ONE = [series('expenses', 'Cheltuieli')]
const TWO = [series('expenses', 'Cheltuieli'), series('income', 'Venituri')]

describe('MapViewerControls', () => {
  it('hides the series picker with one series', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={ONE} activeSeriesId="expenses" onSeriesChange={vi.fn()} />)
    expect(screen.queryByRole('combobox', { name: 'Series' })).not.toBeInTheDocument()
  })

  it('shows the series picker with several series, naming the active one', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={TWO} activeSeriesId="income" onSeriesChange={vi.fn()} />)
    expect(screen.getByRole('combobox', { name: 'Series' })).toHaveTextContent('Venituri')
  })

  it('hides the series picker when switching series is off', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={TWO} activeSeriesId="income" onSeriesChange={vi.fn()} seriesSwitch={false} />)
    expect(screen.queryByRole('combobox', { name: 'Series' })).not.toBeInTheDocument()
  })

  it('switches between map and table', () => {
    const onViewChange = vi.fn()
    render(<MapViewerControls view="map" onViewChange={onViewChange} series={ONE} activeSeriesId="expenses" onSeriesChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: 'Map' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Table' }))
    expect(onViewChange).toHaveBeenCalledWith('table')
  })

  it('has no view switch when the table is off', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={ONE} activeSeriesId="expenses" onSeriesChange={vi.fn()} tableSwitch={false} />)
    expect(screen.queryByRole('radio', { name: 'Table' })).not.toBeInTheDocument()
  })

  it('takes the page’s extra view as a third option', () => {
    const onViewChange = vi.fn()
    render(
      <MapViewerControls<'analysis'>
        view="map"
        onViewChange={onViewChange}
        series={ONE}
        activeSeriesId="expenses"
        onSeriesChange={vi.fn()}
        extraView={{ value: 'analysis', label: 'Analysis' }}
      />,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Analysis' }))
    expect(onViewChange).toHaveBeenCalledWith('analysis')
  })

  it('in a sheet: the view switch first, full width, its words shown beside the icons; then the series', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={TWO} activeSeriesId="income" onSeriesChange={vi.fn()} layout="sheet" />)
    const views = screen.getByLabelText('View')
    const picker = screen.getByRole('combobox', { name: 'Series' })
    expect(views).toHaveClass('w-full')
    expect(views.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const name of ['Map', 'Table']) {
      const item = screen.getByRole('radio', { name })
      expect(item).toHaveClass('flex-1')
      expect(item.querySelector('span')).not.toHaveClass('hidden')
    }
  })

  it('compact: 32 px tall segments and picker, for a group floating on the map', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={TWO} activeSeriesId="income" onSeriesChange={vi.fn()} size="compact" />)
    expect(screen.getByRole('radio', { name: 'Map' })).toHaveClass('h-8')
    expect(screen.getByRole('radio', { name: 'Map' })).not.toHaveClass('h-10')
    expect(screen.getByRole('combobox', { name: 'Series' })).toHaveClass('h-8')
  })

  it('floating: the switch and the picker each on the page’s ground with a hairline border and a small shadow', () => {
    render(<MapViewerControls view="map" onViewChange={vi.fn()} series={TWO} activeSeriesId="income" onSeriesChange={vi.fn()} size="compact" floating />)
    expect(screen.getByLabelText('View')).toHaveClass('shadow-sm')
    expect(screen.getByRole('radio', { name: 'Map' })).toHaveClass('border-border', 'bg-background')
    const picker = screen.getByRole('combobox', { name: 'Series' })
    expect(picker).toHaveClass('border-border', 'bg-background', 'shadow-sm')
    expect(picker).not.toHaveClass('shadow-none')
  })
})
