import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import type { LocalMapSnapshotRecord } from '../local-snapshots/local-map-snapshots-db'
import { MapEditorVersionsDialog } from './map-editor-versions-dialog'

const snapshots = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('../hooks/use-advanced-map-analytics', () => ({ useAdvancedMapAnalyticsSnapshotsQuery: snapshots.query }))

const config = AdvancedMapAnalyticsUrlStateSchema.parse({})

function savedVersion(snapshotId: string, createdAt: string, stateAtSave: 'private' | 'public') {
  return { snapshotId, createdAt, schemaVersion: 1, stateAtSave, title: 'Metro', description: null, config }
}

function localVersion(id: number, source: 'auto' | 'manual', description: string | null = null): LocalMapSnapshotRecord {
  return { id, mapId: 'm1', createdAt: '2026-12-08T11:05:00Z', updatedAt: '2026-12-08T11:05:00Z', source, description, stateAtSave: 'private', mapState: config, mapDescription: '', comparableHash: `h${id}` }
}

function renderDialog(local: readonly LocalMapSnapshotRecord[] = [], hasUnsavedChanges = false) {
  snapshots.query.mockReturnValue({
    isPending: false,
    isError: false,
    data: { snapshots: [savedVersion('s2', '2026-12-08T12:10:00Z', 'public'), savedVersion('s1', '2026-12-06T09:00:00Z', 'private')], page: 1, pageSize: 20, total: 2, hasNextPage: false },
  })
  const handlers = { onRestoreSaved: vi.fn().mockResolvedValue(true), onRestoreLocal: vi.fn().mockResolvedValue(true), onClose: vi.fn() }
  render(<MapEditorVersionsDialog open mapId="m1" localSnapshots={local} hasUnsavedChanges={hasUnsavedChanges} {...handlers} />)
  return handlers
}

describe('MapEditorVersionsDialog', () => {
  it('restores a saved version', async () => {
    const handlers = renderDialog()
    const dialog = screen.getByRole('dialog', { name: 'Versions' })
    expect(snapshots.query).toHaveBeenCalledWith('m1', 1, 20)
    expect(within(dialog).getByRole('button', { name: 'Saved versions' })).toHaveAttribute('aria-pressed', 'true')
    const rows = within(dialog).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByText('Public')).toBeInTheDocument()

    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Go back to it' }))
    expect(handlers.onRestoreSaved).toHaveBeenCalledWith('s1')
    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled())
  })

  it('restores a version this browser keeps', () => {
    const handlers = renderDialog([localVersion(7, 'auto'), localVersion(3, 'manual'), localVersion(2, 'manual', 'Backup before config import')])
    fireEvent.click(screen.getByRole('button', { name: 'In this browser' }))
    expect(screen.getByText('Only this browser keeps them, as a safety net.')).toBeInTheDocument()
    const rows = within(screen.getByRole('dialog')).getAllByRole('listitem')
    expect(within(rows[0]).getByText('automatic')).toBeInTheDocument()
    expect(within(rows[1]).getByText('kept by you')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Backup before config import')).toBeInTheDocument()

    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Go back to it' }))
    expect(handlers.onRestoreLocal).toHaveBeenCalledWith(3)
    expect(handlers.onRestoreSaved).not.toHaveBeenCalled()
  })

  it('says so when this browser keeps none', () => {
    renderDialog([])
    fireEvent.click(screen.getByRole('button', { name: 'In this browser' }))
    expect(screen.getByText('No versions yet.')).toBeInTheDocument()
  })

  it('with unsaved changes, asks in one sentence before going back to a version (M2)', async () => {
    const handlers = renderDialog([localVersion(7, 'auto')], true)
    fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: 'Go back to it' }))

    const ask = await screen.findByRole('alertdialog', { name: 'Go back to this version and lose your unsaved changes?' })
    expect(handlers.onRestoreSaved).not.toHaveBeenCalled()
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }))
    expect(handlers.onRestoreSaved).not.toHaveBeenCalled()

    fireEvent.click(within(screen.getAllByRole('listitem')[1]).getByRole('button', { name: 'Go back to it' }))
    await act(async () => {
      fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Go back to it' }))
    })
    expect(handlers.onRestoreSaved).toHaveBeenCalledWith('s1')

    fireEvent.click(screen.getByRole('button', { name: 'In this browser' }))
    fireEvent.click(within(screen.getAllByRole('listitem')[0]).getByRole('button', { name: 'Go back to it' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Go back to it' }))
    expect(handlers.onRestoreLocal).toHaveBeenCalledWith(7)
  })
})
