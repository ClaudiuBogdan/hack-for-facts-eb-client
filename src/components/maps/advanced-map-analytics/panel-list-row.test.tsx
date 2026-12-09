import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { fireEvent, render, screen } from '@/test/test-utils'
import { ChoiceMark, PanelListRow } from './panel-list-row'

function inList(children: ReactNode) {
  return (
    <DndContext>
      <SortableContext items={['row-1']}>
        <ul>{children}</ul>
      </SortableContext>
    </DndContext>
  )
}

describe('PanelListRow', () => {
  it('has the drag handle, the leading control, the name that opens the editor and the „⋮” menu', async () => {
    const onOpen = vi.fn()
    const onEdit = vi.fn()
    render(
      inList(
        <PanelListRow
          id="row-1"
          name="Quartiles"
          leading={<ChoiceMark active={false} label="Use Quartiles" onChoose={vi.fn()} />}
          title="Quartiles"
          detail="4 classes"
          onOpen={onOpen}
          menu={<DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>}
        />,
      ),
    )
    expect(screen.getByRole('button', { name: 'Move “Quartiles”' })).toBeInTheDocument()
    fireEvent.click(screen.getByText('4 classes'))
    expect(onOpen).toHaveBeenCalledTimes(1)

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Actions for “Quartiles”' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('read-only: no drag handle, no menu, the name does not open anything', () => {
    const onOpen = vi.fn()
    render(
      inList(
        <PanelListRow
          id="row-1"
          name="Quartiles"
          readOnly
          leading={null}
          title="Quartiles"
          onOpen={onOpen}
          menu={<DropdownMenuItem>Edit</DropdownMenuItem>}
        />,
      ),
    )
    expect(screen.queryByRole('button', { name: 'Move “Quartiles”' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Actions for “Quartiles”' })).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('ChoiceMark', () => {
  it('is a pressed toggle for the one in use', () => {
    const onChoose = vi.fn()
    const { rerender } = render(<ChoiceMark active={false} label="Use it" onChoose={onChoose} />)
    const mark = screen.getByRole('button', { name: 'Use it' })
    expect(mark).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(mark)
    expect(onChoose).toHaveBeenCalledTimes(1)

    rerender(<ChoiceMark active label="In use" onChoose={onChoose} />)
    expect(screen.getByRole('button', { name: 'In use' })).toHaveAttribute('aria-pressed', 'true')
  })
})
