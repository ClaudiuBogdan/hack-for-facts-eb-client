import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import { PlaceTable } from './place-table'

describe('PlaceTable', () => {
  it('keeps every column of every row for a screen reader at any width, so a value sits under its own head (Astra r2)', () => {
    render(
      <PlaceTable
        label="Perechi"
        kind="uat"
        valueHead="Cheltuieli"
        extraHead="Populație"
        rows={[
          { key: '1001', place: { name: 'Localitatea 1', context: 'Cluj' }, value: '100 RON', extra: '2.000 loc.' },
          { key: '1002', place: { name: 'Localitatea 2', context: 'Arad' }, value: '90 RON', extra: '1.800 loc.' },
        ]}
        onShow={() => {}}
      />,
    )
    const table = screen.getByRole('table', { name: 'Perechi' })
    const [head, ...rows] = within(table).getAllByRole('row')
    const heads = within(head!).getAllByRole('columnheader')
    for (const row of rows) {
      const cells = within(row).getAllByRole('cell')
      expect(cells).toHaveLength(heads.length)
      // `display: none` would take a cell out of the accessibility tree and shift the next ones under the wrong head.
      for (const cell of cells) expect(cell).not.toHaveClass('hidden')
    }
    expect(within(rows[0]!).getAllByRole('cell')[0]).toHaveTextContent('1')
  })
})
