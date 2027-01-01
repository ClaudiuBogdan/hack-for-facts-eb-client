import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import { DetailTable } from './DetailTable'

function show() {
  render(
    <DetailTable
      data={[
        { id: '65', name: 'Education', budget: 100, committed: 50, paid: 40 },
        { id: '84', name: 'Transport', budget: 200, committed: 80, paid: 20 },
      ]}
      filter={{} as never}
      getSubRows={(parent) => (parent === '84' ? [{ id: '84.03', name: 'Roads', budget: 90, committed: 30, paid: 10 }] : [])}
      currency="RON"
      grouping="fn"
      detailLevel="chapter"
    />,
  )
  return userEvent.setup()
}
const names = () => screen.getAllByRole('row').flatMap((row) => within(row).queryAllByText(/^(Education|Transport)$/).map((cell) => cell.textContent))

describe('DetailTable from the keyboard', () => {
  it('sorts by a column and says which way', async () => {
    const user = show()
    const header = screen.getByRole('columnheader', { name: 'Payments Made' })
    expect(header).not.toHaveAttribute('aria-sort')

    within(header).getByRole('button').focus()
    await user.keyboard('{Enter}')
    expect(header).toHaveAttribute('aria-sort', 'descending')
    expect(header).toHaveAccessibleName('Payments Made')
    expect(names()).toEqual(['Education', 'Transport'])

    await user.keyboard('{Enter}')
    expect(header).toHaveAttribute('aria-sort', 'ascending')
    expect(names()).toEqual(['Transport', 'Education'])
  })

  it('opens a chapter once, and closes it', async () => {
    const user = show()
    const chapter = screen.getByRole('button', { name: 'Transport' })
    expect(chapter).toHaveAttribute('aria-expanded', 'false')

    chapter.focus()
    await user.keyboard(' ')
    expect(chapter).toHaveAttribute('aria-expanded', 'true')
    expect(await screen.findByText('Roads')).toBeInTheDocument()

    await user.keyboard(' ')
    expect(screen.queryByText('Roads')).not.toBeInTheDocument()
  })
})
