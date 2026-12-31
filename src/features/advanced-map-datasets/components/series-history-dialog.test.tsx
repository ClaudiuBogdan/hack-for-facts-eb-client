import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import type { LocalDatasetSnapshotRecord } from '../local-snapshots/local-dataset-snapshots-db'
import { createEmptyAdvancedMapDatasetDraft, type AdvancedMapDatasetDraftRow } from '../types'
import { SeriesHistoryDialog } from './series-history-dialog'

const draftWith = (values: readonly string[]) => {
  const draft = createEmptyAdvancedMapDatasetDraft('series:1')
  const rows = values.map((valueNumber, index): AdvancedMapDatasetDraftRow => ({ uatId: `${index}`, sirutaCode: `${1000 + index}`, cui: `${index}`, name: `U${index}`, countyName: 'Alba', valueNumber, valueJson: null }))
  return { ...draft, rows }
}

const snapshot = (id: number | undefined, source: 'auto' | 'manual', values: readonly string[]): LocalDatasetSnapshotRecord => ({
  id,
  resourceKey: 'series:1',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  source,
  description: null,
  draft: draftWith(values),
  comparableHash: `h${id ?? 'x'}`,
  numberFormat: 'display',
})

describe('SeriesHistoryDialog', () => {
  it('does not count the values of the versions while it is closed', () => {
    const closed = snapshot(1, 'auto', ['4'])
    const readRows = vi.fn(() => closed.draft.rows)
    const draft = Object.defineProperty({ ...closed.draft }, 'rows', { get: readRows })
    render(<SeriesHistoryDialog open={false} snapshots={[{ ...closed, draft }]} onClose={vi.fn()} onKeep={vi.fn()} onRestore={vi.fn()} />)
    expect(readRows).not.toHaveBeenCalled()
  })

  it('lists this browser’s versions with their values and kind, and restores or keeps one', () => {
    const props = { onClose: vi.fn(), onKeep: vi.fn(), onRestore: vi.fn() }
    render(<SeriesHistoryDialog open snapshots={[snapshot(2, 'manual', ['1', '', '2,5']), snapshot(1, 'auto', ['4'])]} {...props} />)
    const dialog = screen.getByRole('dialog', { name: 'Versions in this browser' })
    expect(dialog).toHaveTextContent('Only this browser keeps them, as a safety net. They are not the series’ saved versions.')
    const items = within(dialog).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('2 values · kept by you')
    expect(items[1]).toHaveTextContent('1 value · automatic')

    // Each restore button says which version it restores: its name ends with the version's age.
    const restore = within(items[1]).getByRole('button', { name: /^Go back to it / })
    const age = items[1].querySelector('time')?.textContent ?? ''
    expect(age).not.toBe('')
    expect(restore).toHaveAccessibleName(`Go back to it ${age}`)
    fireEvent.click(restore)
    expect(props.onRestore).toHaveBeenCalledWith(1)
    expect(props.onClose).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Keep the current version' }))
    expect(props.onKeep).toHaveBeenCalled()
  })

  it('a version without an id cannot be restored', () => {
    render(<SeriesHistoryDialog open snapshots={[snapshot(undefined, 'auto', ['1'])]} onClose={vi.fn()} onKeep={vi.fn()} onRestore={vi.fn()} />)
    expect(screen.getByRole('button', { name: /^Go back to it/ })).toBeDisabled()
  })

  it('says so when this browser keeps no version yet', () => {
    render(<SeriesHistoryDialog open snapshots={[]} onClose={vi.fn()} onKeep={vi.fn()} onRestore={vi.fn()} />)
    expect(screen.getByText('No versions yet.')).toBeInTheDocument()
  })
})
