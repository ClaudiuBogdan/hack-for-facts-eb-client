import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import type { GridFilters } from '../hooks/use-visible-rows'
import type { AdvancedMapDatasetDraftRow, AdvancedMapDatasetJsonItem } from '../types'
import { SeriesValuesGrid } from './series-values-grid'

// Each `ValueRow` render reads its UAT's kind once: the calls count the rows drawn.
const level = vi.hoisted(() => ({ calls: [] as (string | null | undefined)[] }))
vi.mock('../utils/uat-level', async (importOriginal) => {
  const original = await importOriginal<typeof import('../utils/uat-level')>()
  return {
    uatLevelLabel: (levelName: string | null | undefined) => {
      level.calls.push(levelName)
      return original.uatLevelLabel(levelName)
    },
  }
})

const row = (
  sirutaCode: string,
  name: string,
  countyName: string,
  valueNumber = '',
  levelName = 'Comuna',
  valueJson: AdvancedMapDatasetJsonItem | null = null,
): AdvancedMapDatasetDraftRow => ({ uatId: sirutaCode, sirutaCode, cui: sirutaCode, name, countyName, levelName, valueNumber, valueJson })

const ROWS = [row('100004', 'Victoria', 'Iași', '12,5'), row('100005', 'Vicovu de Sus', 'Suceava', '', 'Oras'), row('100006', 'Zau', 'Mureș', 'mult')]
const ALL: GridFilters = { query: '', county: '', filledOnly: false }

function renderGrid(overrides: Partial<Parameters<typeof SeriesValuesGrid>[0]> = {}) {
  const props = {
    rows: ROWS,
    totalCount: 3186,
    unit: 'lei',
    filters: ALL,
    jumpTo: null,
    onJumped: vi.fn(),
    onCommit: vi.fn(),
    onNote: vi.fn(),
    onSearchAll: vi.fn(),
    ...overrides,
  }
  return { props, ...render(<SeriesValuesGrid {...props} />) }
}

const input = (place: string) => screen.getByRole('textbox', { name: `Value for ${place}` })

describe('SeriesValuesGrid', () => {
  it('typing redraws one row and commits on blur, tidying the number', async () => {
    const user = userEvent.setup()
    const { props } = renderGrid()
    await user.clear(input('Victoria, Iași'))
    await user.type(input('Victoria, Iași'), '1.234,5')
    expect(props.onCommit).not.toHaveBeenCalled()
    expect(input('Victoria, Iași')).toHaveValue('1.234,5')
    await user.tab()
    expect(props.onCommit).toHaveBeenCalledTimes(1)
    expect(props.onCommit).toHaveBeenCalledWith('100004', '1234,5')
  })

  it('a keystroke redraws only the row typed in', async () => {
    const user = userEvent.setup()
    // One kind per row, so each call names its row.
    const rows = [row('100004', 'Victoria', 'Iași', '12,5', 'Kind A'), row('100005', 'Vicovu de Sus', 'Suceava', '', 'Kind B'), row('100006', 'Zau', 'Mureș', '', 'Kind C')]
    renderGrid({ rows })
    await user.click(input('Victoria, Iași'))
    level.calls.length = 0
    await user.keyboard('34')
    expect(level.calls).toEqual(['Kind A', 'Kind A'])
  })

  it('a row removed while typed in commits its text (no blur fires then)', () => {
    const { props, rerender } = renderGrid()
    fireEvent.change(input('Victoria, Iași'), { target: { value: '1.234,5' } })
    // Scrolled out of the window, or filtered away: the row unmounts without a blur.
    rerender(<SeriesValuesGrid {...props} rows={ROWS.slice(1)} />)
    expect(props.onCommit).toHaveBeenCalledTimes(1)
    expect(props.onCommit).toHaveBeenCalledWith('100004', '1234,5')
  })

  it('a row removed after Esc commits nothing', () => {
    const { props, rerender } = renderGrid()
    fireEvent.change(input('Victoria, Iași'), { target: { value: '99' } })
    fireEvent.keyDown(input('Victoria, Iași'), { key: 'Escape' })
    rerender(<SeriesValuesGrid {...props} rows={ROWS.slice(1)} />)
    expect(props.onCommit).not.toHaveBeenCalled()
  })

  it('offers the full keyboard, so an iPhone can type a minus', () => {
    renderGrid()
    expect(input('Victoria, Iași')).not.toHaveAttribute('inputmode')
  })

  it('does not flag a number while it is being typed, only what was committed', () => {
    renderGrid()
    fireEvent.change(input('Victoria, Iași'), { target: { value: '-' } })
    expect(input('Victoria, Iași')).not.toHaveAttribute('aria-invalid')
    expect(input('Zau, Mureș')).toHaveAttribute('aria-invalid', 'true')
  })

  it('leaving a field without a change commits nothing', async () => {
    const user = userEvent.setup()
    const { props } = renderGrid()
    await user.click(input('Victoria, Iași'))
    await user.tab()
    await user.clear(input('Vicovu de Sus, Suceava'))
    await user.tab()
    expect(props.onCommit).not.toHaveBeenCalled()
  })

  it('Esc drops the typing; Enter moves to the next row, ⇧Enter to the one before', async () => {
    const user = userEvent.setup()
    const { props } = renderGrid()
    await user.type(input('Victoria, Iași'), '99')
    await user.keyboard('{Escape}')
    expect(input('Victoria, Iași')).toHaveValue('12,5')
    await user.tab()
    expect(props.onCommit).not.toHaveBeenCalled()

    await user.type(input('Vicovu de Sus, Suceava'), '7.5{Enter}')
    expect(props.onCommit).toHaveBeenCalledWith('100005', '7,5')
    await waitFor(() => expect(input('Zau, Mureș')).toHaveFocus())
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    await waitFor(() => expect(input('Vicovu de Sus, Suceava')).toHaveFocus())
  })

  it('names every value field after its UAT and flags text that is not a number', () => {
    renderGrid()
    expect(input('Victoria, Iași')).not.toHaveAttribute('aria-invalid')
    expect(input('Victoria, Iași')).toHaveAttribute('data-value-siruta', '100004')
    const wrong = input('Zau, Mureș')
    expect(wrong).toHaveAttribute('aria-invalid', 'true')
    expect(wrong).toHaveAccessibleDescription('Not a number.')
  })

  it('says a UAT’s kind in words, except for a commune', () => {
    renderGrid()
    expect(screen.getAllByText('Town').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Commune|Comuna|Oras/)).toBeNull()
  })

  it('heads the value column with the unit', () => {
    renderGrid()
    expect(screen.getAllByText('Value (lei)').length).toBeGreaterThan(0)
  })

  it('opens a UAT’s note: „add” while it has none, the note’s text once it has one', () => {
    const { props } = renderGrid({ rows: [row('100004', 'Victoria', 'Iași', '', 'Comuna', { type: 'link', value: { url: 'https://example.ro/a', label: 'Sursa' } }), ROWS[1]] })
    const note = screen.getByRole('button', { name: 'Note for Victoria, Iași' })
    expect(note).toHaveTextContent('Sursa')
    fireEvent.click(note)
    expect(props.onNote).toHaveBeenCalledWith('100004')
    fireEvent.click(screen.getByRole('button', { name: 'Add a note for Vicovu de Sus, Suceava' }))
    expect(props.onNote).toHaveBeenCalledWith('100005')
  })

  it('searching under „Doar completate” offers the same search in all rows', () => {
    const { props, rerender } = renderGrid({ rows: [ROWS[0]], filters: { query: 'Vic', county: '', filledOnly: true } })
    fireEvent.click(screen.getByRole('button', { name: 'Search “Vic” in all 3,186' }))
    expect(props.onSearchAll).toHaveBeenCalledTimes(1)

    // And when no filled row matches.
    rerender(<SeriesValuesGrid {...props} rows={[]} filters={{ query: 'Vic', county: '', filledOnly: true }} />)
    expect(screen.getByText('No filled UAT matches.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Search “Vic” in all 3,186' }))
    expect(props.onSearchAll).toHaveBeenCalledTimes(2)
  })

  it('with nothing filled yet, offers all the rows', () => {
    renderGrid({ rows: [], filters: { ...ALL, filledOnly: true } })
    expect(screen.getByText('No UAT has a value yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show all 3,186' })).toBeInTheDocument()
  })

  it('says how many rows show', () => {
    renderGrid()
    expect(screen.getByText(/^3 of 3,186 UATs shown\./)).toBeInTheDocument()
  })

  it('without a search, says no UAT matches without empty quotes', () => {
    renderGrid({ rows: [], filters: { ...ALL, county: 'Ilfov' } })
    expect(screen.getByText('No UAT matches.')).toBeInTheDocument()
  })

  it('drops a jump to a row that is not on the list', () => {
    const onJumped = vi.fn()
    renderGrid({ rows: ROWS.slice(0, 1), jumpTo: '100006', onJumped })
    expect(onJumped).toHaveBeenCalledTimes(1)
  })

  it('jumps to a row asked for and puts the cursor in its field', async () => {
    const onJumped = vi.fn()
    renderGrid({ jumpTo: '100006', onJumped })
    await waitFor(() => expect(input('Zau, Mureș')).toHaveFocus())
    expect(onJumped).toHaveBeenCalled()
  })
})
