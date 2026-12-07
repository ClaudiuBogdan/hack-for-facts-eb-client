import { useRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema, type MapGroupWorkspace } from '@/schemas/advanced-map-analytics'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import type { MapViewerDisplay } from '../map/map-viewer-layers'
import { EMPTY_MAP_VIEWER_TABLE_DATA, type MapViewerModel } from '../model/map-viewer-model'
import { MapViewerDetails } from './map-viewer-details'
import { MapViewerSettings, MapViewerSettingsButton, MapViewerSettingsPanel } from './map-viewer-settings-panel'

vi.mock('@/hooks/useGeoJson', () => ({
  useGeoJsonData: () => ({
    data: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: null, properties: { natcode: '1001', name: 'Alba', county: 'Brașov', natLevName: 'Comuna' } }],
    },
    error: null,
  }),
}))

const ZONES: MapGroupWorkspace = {
  id: 'zones',
  key: 'zones',
  label: 'Zone metropolitane',
  groups: [
    { id: 'g-a', label: 'Zona A', memberSirutaCodes: ['2001'] },
    { id: 'g-b', label: 'Zona B', memberSirutaCodes: ['2002'] },
  ],
}
const REGIONS: MapGroupWorkspace = { id: 'regions', key: 'regions', label: 'Regiuni', groups: [] }
const SHOWN: MapViewerDisplay = { outlines: true, labels: true }

function model(overrides: Partial<MapViewerModel> = {}): MapViewerModel {
  const definition = {} as MapViewerModel['series'][number]['definition']
  return {
    title: 'Harta de test',
    description: '',
    series: [
      { id: 'expenses', label: 'Cheltuieli', unit: 'RON', definition },
      { id: 'per-person', label: 'Cheltuieli pe locuitor', unit: 'RON/loc.', definition },
      { id: 'expenses-zones', label: 'Cheltuieli pe zonă', unit: 'RON', definition },
    ],
    activeSeriesId: 'expenses',
    activeSeriesDomain: 'uat',
    activeGroupWorkspace: ZONES,
    valuesBySiruta: new Map(),
    unfilteredValuesBySiruta: new Map(),
    groupAggregates: new Map(),
    tableData: {
      ...EMPTY_MAP_VIEWER_TABLE_DATA,
      domainsBySeriesId: new Map([
        ['expenses', { type: 'uat' }],
        ['per-person', { type: 'uat' }],
        ['expenses-zones', { type: 'group', groupWorkspaceId: 'zones' }],
      ]),
    },
    bins: { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined },
    notesBySiruta: new Map(),
    warnings: [],
    status: 'ready',
    mapState: { ...AdvancedMapAnalyticsUrlStateSchema.parse({}), groupWorkspaces: [ZONES, REGIONS] },
    mapViewType: 'UAT',
    ...overrides,
  }
}

/** The page's wiring: the button beside Map | Table, the panel while open, the selection's inline details in it. */
function Page({ selectable, onClear = () => {} }: Readonly<{ selectable?: boolean; onClear?: () => void }>) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const viewer = model()
  return (
    <>
      <MapViewerSettingsButton ref={button} open={open} panelId="settings" onToggle={() => setOpen(!open)} />
      {open ? (
        <MapViewerSettingsPanel
          id="settings"
          model={viewer}
          display={SHOWN}
          onSeriesChange={() => {}}
          onDisplayChange={() => {}}
          onClose={() => setOpen(false)}
          returnFocusTo={button}
          selection={selectable ? <MapViewerDetails model={viewer} selected={{ kind: 'uat', siruta: '1001' }} onClose={onClear} placement="inline" /> : undefined}
        />
      ) : null}
    </>
  )
}

function settings(overrides: Partial<MapViewerModel> = {}, handlers: Partial<{ onSeriesChange: (id: string) => void; onDisplayChange: (display: MapViewerDisplay) => void }> = {}) {
  return <MapViewerSettings model={model(overrides)} display={SHOWN} onSeriesChange={handlers.onSeriesChange ?? (() => {})} onDisplayChange={handlers.onDisplayChange ?? (() => {})} />
}

describe('MapViewerSettingsButton and MapViewerSettingsPanel', () => {
  it('toggles the panel, and aria-expanded says whether it is open', () => {
    render(<Page />)
    const button = screen.getByRole('button', { name: 'Map settings' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-controls', 'settings')
    expect(screen.queryByRole('complementary', { name: 'Map settings' })).toBeNull()

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    const panel = screen.getByRole('complementary', { name: 'Map settings' })
    expect(panel).toHaveAttribute('id', 'settings')
    // Not a modal: no dialog, and the focus goes to its heading.
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(panel).getByRole('heading', { name: 'Map settings' })).toHaveFocus()

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('complementary', { name: 'Map settings' })).toBeNull()
  })

  it('closes on Esc and on its close button, and gives the focus back to the button', () => {
    render(<Page />)
    const button = screen.getByRole('button', { name: 'Map settings' })
    fireEvent.click(button)
    fireEvent.keyDown(screen.getByRole('heading', { name: 'Map settings' }), { key: 'Escape' })
    expect(screen.queryByRole('complementary', { name: 'Map settings' })).toBeNull()
    expect(button).toHaveFocus()

    fireEvent.click(button)
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Map settings' })).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('complementary', { name: 'Map settings' })).toBeNull()
    expect(button).toHaveFocus()
  })

  it('leaves an Esc already handled by a layer inside it (a popover) to that layer', () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    const heading = screen.getByRole('heading', { name: 'Map settings' })
    heading.addEventListener('keydown', (event) => event.preventDefault())
    fireEvent.keyDown(heading, { key: 'Escape' })
    expect(screen.getByRole('complementary', { name: 'Map settings' })).toBeInTheDocument()
  })

  it('leads with the selection, unlabelled, with one ✕ (the panel’s); „Deselect" ends the selection and the panel stays', () => {
    const onClear = vi.fn()
    render(<Page selectable onClear={onClear} />)
    fireEvent.click(screen.getByRole('button', { name: 'Map settings' }))
    const panel = screen.getByRole('complementary', { name: 'Map settings' })
    const selection = within(panel).getByRole('complementary', { name: 'Comuna Alba' })
    // First in the body, before the series; no „Selection" label.
    expect(selection.closest('[data-settings-selection]')?.parentElement?.firstElementChild).toBe(selection.closest('[data-settings-selection]'))
    expect(within(panel).queryByText('Selection')).toBeNull()
    expect(within(selection).getByText('Brașov')).toBeInTheDocument()
    // A missing value is small words with a swatch, never large.
    expect(within(selection).getByText('No data')).toHaveClass('text-sm')
    expect(within(panel).getAllByRole('button', { name: 'Close' })).toHaveLength(1)

    fireEvent.click(within(selection).getByRole('button', { name: 'Deselect' }))
    expect(onClear).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('complementary', { name: 'Map settings' })).toBeInTheDocument()
  })
})

describe('MapViewerSettings', () => {
  it('is one radio group: the active row checked, the meta ending with the scope, a click choosing', () => {
    const onSeriesChange = vi.fn()
    const { rerender } = render(settings({}, { onSeriesChange }))
    const options = within(screen.getByRole('radiogroup', { name: 'Data series' })).getAllByRole('radio')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveAttribute('aria-checked', 'true')
    expect(options[1]).toHaveAttribute('aria-checked', 'false')
    // The scope ends the meta line; there is no scope column.
    expect(within(options[0]).getByText('RON · per UAT')).toBeInTheDocument()
    expect(within(options[2]).getByText('RON · per group')).toBeInTheDocument()

    fireEvent.click(options[2])
    expect(onSeriesChange).toHaveBeenLastCalledWith('expenses-zones')

    // The page writes the choice to the address; the model then makes it the active series.
    rerender(settings({ activeSeriesId: 'expenses-zones' }, { onSeriesChange }))
    expect(within(screen.getByRole('radiogroup', { name: 'Data series' })).getAllByRole('radio')[2]).toHaveAttribute('aria-checked', 'true')
  })

  it('moves the choice with the arrow keys at once, on a quick press too, and wraps at both ends', () => {
    const onSeriesChange = vi.fn()
    const { rerender } = render(settings({ activeSeriesId: 'expenses-zones' }, { onSeriesChange }))
    const options = () => within(screen.getByRole('radiogroup', { name: 'Data series' })).getAllByRole('radio')
    // A script's press: the key goes up before Radix's own timer would have moved the focus.
    const press = (target: Element, key: string) => {
      fireEvent.keyDown(target, { key })
      fireEvent.keyUp(target, { key })
    }

    options()[2].focus()
    press(options()[2], 'ArrowDown')
    expect(options()[0]).toHaveFocus()
    expect(onSeriesChange).toHaveBeenLastCalledWith('expenses')

    rerender(settings({ activeSeriesId: 'expenses' }, { onSeriesChange }))
    press(options()[0], 'ArrowUp')
    expect(options()[2]).toHaveFocus()
    expect(onSeriesChange).toHaveBeenLastCalledWith('expenses-zones')

    rerender(settings({ activeSeriesId: 'expenses-zones' }, { onSeriesChange }))
    press(options()[2], 'ArrowUp')
    expect(options()[1]).toHaveFocus()
    expect(onSeriesChange).toHaveBeenLastCalledWith('per-person')
    press(options()[1], 'ArrowRight')
    expect(onSeriesChange).toHaveBeenLastCalledWith('expenses-zones')
  })

  it('searches the series past eight', () => {
    const definition = {} as MapViewerModel['series'][number]['definition']
    const many = Array.from({ length: 9 }, (_, index) => ({ id: `s${index}`, label: index === 4 ? 'Populație' : `Serie ${index}`, unit: undefined, definition }))
    const { rerender } = render(settings({ series: many.slice(0, 8), activeSeriesId: 's0' }))
    expect(screen.queryByRole('searchbox')).toBeNull()
    rerender(settings({ series: many, activeSeriesId: 's0' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'populatie' } })
    expect(within(screen.getByRole('radiogroup', { name: 'Data series' })).getAllByRole('radio').map((option) => option.textContent)).toEqual(['Populație'])
  })

  it('states the group set drawn, with its group count, and no radios', () => {
    render(settings())
    const groups = screen.getByRole('region', { name: 'Groups' })
    expect(within(groups).queryByRole('radio')).toBeNull()
    expect(within(groups).getByText('Zone metropolitane')).toBeInTheDocument()
    expect(within(groups).getByText('2 groups')).toBeInTheDocument()
    expect(within(groups).queryByText('Regiuni')).toBeNull()
    expect(within(groups).getByRole('switch', { name: 'Outlines' })).toBeChecked()
    expect(within(groups).getByRole('switch', { name: 'Names on the map' })).toBeChecked()
  })

  it('says „No groups" when the map has sets but none is drawn, without the outlines switch', () => {
    render(settings({ activeGroupWorkspace: undefined }))
    const groups = screen.getByRole('region', { name: 'Groups' })
    expect(within(groups).getByText('No groups')).toBeInTheDocument()
    expect(within(groups).queryByRole('switch', { name: 'Outlines' })).toBeNull()
  })

  it('with no group sets, titles the section „On the map" and keeps only the names switch', () => {
    render(settings({ activeGroupWorkspace: undefined, mapState: AdvancedMapAnalyticsUrlStateSchema.parse({}) }))
    expect(screen.queryByRole('region', { name: 'Groups' })).toBeNull()
    const onMap = screen.getByRole('region', { name: 'On the map' })
    expect(within(onMap).queryByRole('switch', { name: 'Outlines' })).toBeNull()
    expect(within(onMap).getByRole('switch', { name: 'Names on the map' })).toBeChecked()
  })

  it('switches the outlines and the names, each on its own', () => {
    const onDisplayChange = vi.fn()
    render(settings({}, { onDisplayChange }))
    fireEvent.click(screen.getByRole('switch', { name: 'Names on the map' }))
    expect(onDisplayChange).toHaveBeenLastCalledWith({ outlines: true, labels: false })
    fireEvent.click(screen.getByRole('switch', { name: 'Outlines' }))
    expect(onDisplayChange).toHaveBeenLastCalledWith({ outlines: false, labels: true })
  })

  it('opens „About this map" from a row at the end, and has no About row without it', () => {
    const onAbout = vi.fn()
    const { rerender } = render(<MapViewerSettings model={model()} display={SHOWN} onSeriesChange={() => {}} onDisplayChange={() => {}} onAbout={onAbout} />)
    const about = screen.getByRole('button', { name: 'About this map' })
    expect(screen.queryByText('About')).toBeNull()
    fireEvent.click(about)
    expect(onAbout).toHaveBeenCalledWith(about)

    rerender(settings())
    expect(screen.queryByRole('button', { name: 'About this map' })).toBeNull()
  })
})
