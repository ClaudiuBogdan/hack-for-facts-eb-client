import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createDefaultAdvancedMapAnalyticsSeries,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics'
import { fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { EMPTY_MAP_VIEWER_TABLE_DATA, type MapViewerModel } from '../model/map-viewer-model'
import { MapViewerAboutDialog, type MapViewerAboutAt } from './map-viewer-about-dialog'
import { MapViewerDescriptionLine } from './map-viewer-description'
import { MapViewerSourceLine } from './map-viewer-legend'

const expenses = { ...createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly'), id: 'expenses' } as MapSupportedSeries
const DESCRIPTION = 'Primul paragraf.\n\n## Cum se citește\n\n- Culoarea vine din total.'

const MODEL: MapViewerModel = {
  title: 'Harta de test',
  description: DESCRIPTION,
  series: [{ id: 'expenses', label: 'Cheltuieli', unit: 'RON', definition: expenses }],
  activeSeriesId: 'expenses',
  activeSeriesDomain: 'uat',
  activeGroupWorkspace: undefined,
  valuesBySiruta: new Map(),
  unfilteredValuesBySiruta: new Map(),
  groupAggregates: new Map(),
  tableData: EMPTY_MAP_VIEWER_TABLE_DATA,
  bins: { activeBinsPreset: undefined, binsClassification: { groupsBySiruta: new Map(), palette: [], warnings: [] }, binsCanApply: false, activeNoDataConfig: undefined },
  notesBySiruta: new Map(),
  warnings: [{ type: 'server_note', message: 'The units differ.' }],
  status: 'ready',
  mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ series: [expenses] }),
  mapViewType: 'UAT',
}

/** The page's wiring: „More" and the Notes marker open the same dialog, at the top or at the notes. */
function Page() {
  const [open, setOpen] = useState<{ readonly at: MapViewerAboutAt; readonly opener: HTMLElement } | null>(null)
  return (
    <>
      <MapViewerDescriptionLine markdown={MODEL.description} onMore={(opener) => setOpen({ at: 'top', opener })} />
      <MapViewerSourceLine model={MODEL} onNotes={(opener) => setOpen({ at: 'notes', opener })} />
      <MapViewerAboutDialog model={MODEL} at={open?.at ?? null} opener={open?.opener} onClose={() => setOpen(null)} />
    </>
  )
}

afterEach(() => vi.restoreAllMocks())

describe('MapViewerAboutDialog', () => {
  it('opens from „More" with the whole description, the source and the notes, and gives the focus back on Esc', async () => {
    render(<Page />)
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.click(more)

    const dialog = screen.getByRole('dialog', { name: 'Harta de test' })
    expect(await within(dialog).findByRole('heading', { name: 'Cum se citește' })).toBeInTheDocument()
    expect(within(dialog).getByText('Culoarea vine din total.')).toBeInTheDocument()
    expect(within(dialog).getByText('Source: Execution analytics · Transparenta.eu')).toBeInTheDocument()
    expect(within(dialog).getByText('The units differ.')).toBeInTheDocument()
    expect(dialog.querySelector('[data-about-body]')).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto')

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(more).toHaveFocus())
  })

  it('opens from the Notes marker at the notes, the same dialog', async () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: /Notes/ }))
    const dialog = screen.getByRole('dialog', { name: 'Harta de test' })
    const notes = within(dialog).getByRole('heading', { name: /Notes/ })
    await waitFor(() => expect(notes).toHaveFocus())
    expect(within(dialog).getByText('The units differ.')).toBeInTheDocument()
    expect(await within(dialog).findByText('Primul paragraf.')).toBeInTheDocument()
  })

  it('closes with its close button', async () => {
    render(<Page />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
