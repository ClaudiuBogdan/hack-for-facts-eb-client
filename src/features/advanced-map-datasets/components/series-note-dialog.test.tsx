import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { AdvancedMapDatasetDraftRow, AdvancedMapDatasetJsonItem } from '../types'
import { SeriesNoteDialog } from './series-note-dialog'

const row = (valueJson: AdvancedMapDatasetJsonItem | null): AdvancedMapDatasetDraftRow => ({
  uatId: '100004',
  sirutaCode: '100004',
  cui: '4540',
  name: 'Victoria',
  countyName: 'Iași',
  levelName: 'Oras',
  valueNumber: '',
  valueJson,
})

function renderNote(note: AdvancedMapDatasetJsonItem | null) {
  const props = { row: row(note), onApply: vi.fn(), onClose: vi.fn() }
  render(<SeriesNoteDialog {...props} />)
  return props
}

describe('SeriesNoteDialog', () => {
  it('names the UAT and its codes once, and keeps a text note', () => {
    const props = renderNote(null)
    expect(screen.getByRole('dialog', { name: 'Note · Victoria' })).toHaveTextContent('Town · Iași · SIRUTA 100004')
    expect(screen.queryByRole('button', { name: 'Delete the note' })).toBeNull()
    fireEvent.change(screen.getByRole('textbox', { name: 'Text' }), { target: { value: '  Date din 2024 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(props.onApply).toHaveBeenCalledWith('100004', { type: 'text', value: { text: 'Date din 2024' } })
    expect(props.onClose).toHaveBeenCalled()
  })

  it('maps a link and a Markdown note to their payloads, and refuses a partial address', () => {
    const props = renderNote(null)
    fireEvent.click(screen.getByRole('button', { name: 'Web link' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Web address' }), { target: { value: 'example.ro' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(props.onApply).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Web address' })).toHaveAccessibleDescription('Write a full address that starts with https://')

    // Words after the address: the API would refuse it, so the form does.
    fireEvent.change(screen.getByRole('textbox', { name: 'Web address' }), { target: { value: 'https://example.ro some words' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(props.onApply).not.toHaveBeenCalled()

    fireEvent.change(screen.getByRole('textbox', { name: 'Web address' }), { target: { value: 'https://example.ro/date' } })
    fireEvent.change(screen.getByRole('textbox', { name: /Link text/ }), { target: { value: 'Sursa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(props.onApply).toHaveBeenLastCalledWith('100004', { type: 'link', value: { url: 'https://example.ro/date', label: 'Sursa' } })
  })

  it('opens an existing note in its kind; Markdown keeps its text', () => {
    const props = renderNote({ type: 'markdown', value: { markdown: '**Notă**' } })
    expect(screen.getByRole('button', { name: 'Markdown' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(props.onApply).toHaveBeenCalledWith('100004', { type: 'markdown', value: { markdown: '**Notă**' } })
  })

  it('a link without a label sends none; deleting or emptying the note removes it', () => {
    const props = renderNote({ type: 'link', value: { url: 'https://example.ro', label: null } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(props.onApply).toHaveBeenLastCalledWith('100004', { type: 'link', value: { url: 'https://example.ro', label: null } })
    fireEvent.click(screen.getByRole('button', { name: 'Delete the note' }))
    expect(props.onApply).toHaveBeenLastCalledWith('100004', null)
  })
})
