import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { SeriesLeaveDialog } from './series-leave-dialog'

function Page({ onDiscard, onSaveAndLeave }: Readonly<{ onDiscard: () => void; onSaveAndLeave: () => void }>) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Back
      </button>
      <SeriesLeaveDialog open={open} title="Sate" changes={3} onStay={() => setOpen(false)} onDiscard={onDiscard} onSaveAndLeave={onSaveAndLeave} />
    </>
  )
}

describe('SeriesLeaveDialog', () => {
  it('asks in one sentence, with one filled button', () => {
    const onDiscard = vi.fn()
    const onSaveAndLeave = vi.fn()
    render(<Page onDiscard={onDiscard} onSaveAndLeave={onSaveAndLeave} />)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Leave without saving?' })
    expect(dialog).toHaveTextContent('You have 3 unsaved changes to “Sate”.')
    fireEvent.click(screen.getByRole('button', { name: 'Leave unsaved' }))
    expect(onDiscard).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Save and leave' }))
    expect(onSaveAndLeave).toHaveBeenCalled()
  })

  it('after „Stay”, the focus is back where it was', async () => {
    render(<Page onDiscard={vi.fn()} onSaveAndLeave={vi.fn()} />)
    const back = screen.getByRole('button', { name: 'Back' })
    back.focus()
    fireEvent.click(back)
    await screen.findByRole('alertdialog')
    fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull()
      expect(back).toHaveFocus()
    })
  })
})
