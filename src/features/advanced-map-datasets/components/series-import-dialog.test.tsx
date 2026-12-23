import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import type { AdvancedMapDatasetReferenceRow } from '../types'
import type { ImportLine } from '../utils/import-rows'
import { SeriesImportDialog } from './series-import-dialog'

const uat = (sirutaCode: string, name: string, countyName: string): AdvancedMapDatasetReferenceRow => ({ uatId: sirutaCode, sirutaCode, cui: sirutaCode, name, countyName, levelName: 'Comuna' })
const DIRECTORY = [uat('100004', 'Victoria', 'Iași'), uat('100005', 'Victoria', 'Brașov'), uat('100006', 'Zau', 'Mureș')]

function renderDialog(overrides: Partial<Parameters<typeof SeriesImportDialog>[0]> = {}) {
  const props = { open: true, directory: DIRECTORY, filledCount: 0, onImport: vi.fn(), onClose: vi.fn(), ...overrides }
  return { props, ...render(<SeriesImportDialog {...props} />) }
}

const paste = (text: string) => fireEvent.change(screen.getByRole('textbox', { name: 'The lines to import' }), { target: { value: text } })

describe('SeriesImportDialog', () => {
  it('opens with the cursor in its text field', () => {
    renderDialog()
    expect(screen.getByRole('textbox', { name: 'The lines to import' })).toHaveFocus()
  })

  it('the import preview shows what was understood', () => {
    renderDialog()
    paste('100004\t1.234\n100004\t12.5\n100006\t1.234,5')
    const preview = screen.getByRole('list', { name: 'How I read the first lines' })
    expect(within(preview).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Victoria, Iași12,5', 'Zau, Mureș1234,5'])
    expect(screen.getByText('2 lines recognised')).toBeInTheDocument()

    // The ambiguous „1.234” is not guessed at: listed, with its reason.
    fireEvent.click(screen.getByRole('button', { name: '1 line not recognised' }))
    expect(screen.getByText(/“1\.234” can mean 1234 or 1,234\. Write it without the dot or with a comma\./)).toBeInTheDocument()
    expect(screen.getByText('line 1:')).toBeInTheDocument()
  })

  it('shows conflicts by resolved code before importing only the distinct place', () => {
    const { props } = renderDialog()
    paste('100004;2\nVictoria, Iași;9\nZau;3')
    fireEvent.click(screen.getByRole('button', { name: '2 lines not recognised' }))
    expect(screen.getAllByText(/SIRUTA 100004 has different values/)).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 value' }))
    expect(props.onImport).toHaveBeenCalledWith({ lines: [expect.objectContaining({ sirutaCode: '100006', display: '3' })], overwrite: true })
  })

  it.each(['resolve', 'reject'])('clears the previous file immediately and ignores a late %s', async (outcome) => {
    const { props } = renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'From file' }))
    const picker = document.querySelector<HTMLInputElement>('input[type="file"]')!
    const choose = (file: File) => fireEvent.change(picker, { target: { files: [file] } })
    choose(new File(['100004;1'], 'first.csv'))
    await screen.findByText('first.csv')
    const slow = new File([], 'slow.csv')
    let finish!: () => void
    const pending = new Promise<string>((resolve, reject) => {
      finish = () => outcome === 'resolve' ? resolve('100004;2') : reject(new Error('unreadable'))
    })
    vi.spyOn(slow, 'text').mockReturnValue(pending)
    choose(slow)
    expect(screen.queryByText('first.csv')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled()
    choose(new File(['100006;3'], 'last.csv'))
    await screen.findByText('last.csv')
    await act(async () => finish())
    expect(screen.getByText('last.csv')).toBeInTheDocument()
    expect(screen.queryByText(/couldn’t read this file/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 value' }))
    expect(props.onImport).toHaveBeenCalledWith({ lines: [expect.objectContaining({ sirutaCode: '100006', display: '3' })], overwrite: true })
  })

  it('words every reason a line was not understood', () => {
    renderDialog()
    paste(['Victoria\t3', 'Atlantida\t3', '999999\t3', '100006\tmult', '100006'].join('\n'))
    fireEvent.click(screen.getByRole('button', { name: '5 lines not recognised' }))
    const problems = screen.getByRole('list', { name: 'Lines not recognised' })
    const text = problems.textContent ?? ''
    expect(text).toContain('2 UATs are named “Victoria”')
    expect(text).toContain('I can’t find the UAT “Atlantida”')
    expect(text).toContain('SIRUTA 999999 is not in the list of UATs')
    expect(text).toContain('“mult” is not a number')
    expect(text).toContain('the value is missing')
    expect(screen.getByRole('button', { name: 'Import' })).toBeDisabled()
  })

  it('imports the understood lines and leaves out the rest, in one action', () => {
    const onImport = vi.fn<(input: { lines: readonly ImportLine[]; overwrite: boolean }) => void>()
    const { props } = renderDialog({ filledCount: 4, onImport })
    paste('100004;12,5\nAtlantida;3\nZau, Mureș;8')
    const overwrite = screen.getByRole('checkbox', { name: 'Replace the values you already have for the same UATs' })
    expect(overwrite).toBeChecked()
    fireEvent.click(overwrite)
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 values' }))
    expect(onImport).toHaveBeenCalledTimes(1)
    const { lines, overwrite: replace } = onImport.mock.calls[0][0]
    expect(lines.map((line) => [line.sirutaCode, line.display])).toEqual([
      ['100004', '12,5'],
      ['100006', '8'],
    ])
    expect(replace).toBe(false)
    expect(props.onClose).toHaveBeenCalled()
  })

  it('a headed row with neither a value nor a note is not counted as a value', () => {
    renderDialog()
    paste('siruta;value\n100004;\n100006;4,5')
    expect(screen.getByText('1 line recognised')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 1 value' })).toBeEnabled()
  })

  it('offers no overwrite choice when nothing is filled yet', () => {
    renderDialog({ filledCount: 0 })
    paste('100004\t1')
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('reads a chosen file the same way', async () => {
    const { container } = renderDialog()
    fireEvent.click(screen.getByRole('button', { name: 'From file' }))
    expect(screen.getByRole('button', { name: 'From file' })).toHaveAttribute('aria-pressed', 'true')
    const file = new File(['siruta;value\n100006;4,5\n'], 'valori.csv', { type: 'text/csv' })
    const picker = container.ownerDocument.querySelector<HTMLInputElement>('input[type="file"]')
    expect(picker).not.toBeNull()
    fireEvent.change(picker!, { target: { files: [file] } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Import 1 value' })).toBeEnabled())
    expect(screen.getByText('valori.csv')).toBeInTheDocument()
  })
})
