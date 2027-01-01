import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MemberSpeechesFilterSheet, MemberSpeechesFilterTriggerButton } from './member-speeches-filter-sheet'
import { MemberVotesFilterSheet, MemberVotesFilterTriggerButton } from './member-votes-filter-sheet'

const SHEETS = [
  ['votes', MemberVotesFilterTriggerButton, MemberVotesFilterSheet],
  ['speeches', MemberSpeechesFilterTriggerButton, MemberSpeechesFilterSheet],
] as const

/** The button and the sheet are siblings on the page, so the sheet itself has to take the keyboard and give it back. */
describe.each(SHEETS)('the filter panel of a member’s %s, from the keyboard', (_tab, Trigger, Sheet) => {
  function Page() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <Trigger activeCount={0} onClick={() => setOpen(true)} />
        <Sheet open={open} onOpenChange={setOpen} search={{}} onChange={vi.fn()} onClearAll={vi.fn()} />
      </>
    )
  }

  it('takes the focus into the panel, and gives it back to the button', async () => {
    render(<Page />)
    const button = screen.getByRole('button', { name: /Filtre/u })
    button.focus()
    fireEvent.click(button)
    const panel = screen.getByRole('dialog')
    await waitFor(() => expect(panel).toHaveFocus())

    fireEvent.keyDown(panel, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(button).toHaveFocus())
  })
})
