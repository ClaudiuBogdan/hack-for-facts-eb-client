import { useState } from 'react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@/test/test-utils'
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from './alert-dialog'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './dialog'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from './sheet'

const KINDS = {
  sheet: ({ onClose }: { readonly onClose?: (event: Event) => void }) => (
    <SheetContent aria-describedby={undefined} onCloseAutoFocus={onClose}>
      <SheetTitle>Panel</SheetTitle>
    </SheetContent>
  ),
  dialog: ({ onClose }: { readonly onClose?: (event: Event) => void }) => (
    <DialogContent aria-describedby={undefined} onCloseAutoFocus={onClose}>
      <DialogTitle>Panel</DialogTitle>
    </DialogContent>
  ),
  alert: ({ onClose }: { readonly onClose?: (event: Event) => void }) => (
    <AlertDialogContent aria-describedby={undefined} onCloseAutoFocus={onClose}>
      <AlertDialogTitle>Panel</AlertDialogTitle>
    </AlertDialogContent>
  ),
} as const
const ROOTS = { sheet: Sheet, dialog: Dialog, alert: AlertDialog } as const

/** The page holds `open` and opens the panel by a plain button, which goes away when the panel says so. */
function Page({ kind, removesButton = false, onClose }: { readonly kind: keyof typeof KINDS; readonly removesButton?: boolean; readonly onClose?: (event: Event) => void }) {
  const [open, setOpen] = useState(false)
  const Root = ROOTS[kind]
  const Content = KINDS[kind]
  return (
    <>
      <button type="button">Other</button>
      {!(removesButton && open) && (
        <button type="button" onClick={() => setOpen(true)}>
          Filters
        </button>
      )}
      <Root open={open} onOpenChange={setOpen}>
        <Content onClose={onClose} />
      </Root>
    </>
  )
}

async function openAndClose() {
  const user = userEvent.setup()
  screen.getByRole('button', { name: 'Filters' }).focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Panel')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByText('Panel')).not.toBeInTheDocument())
}

describe.each(['sheet', 'dialog', 'alert'] as const)('a closed %s', (kind) => {
  it('gives the focus back to the button that opened it', async () => {
    render(<Page kind={kind} />)
    await openAndClose()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus())
  })

  it('leaves the focus to a page that places it itself', async () => {
    const onClose = () => screen.getByRole('button', { name: 'Other' }).focus()
    render(<Page kind={kind} onClose={kind === 'alert' ? (event) => { event.preventDefault(); onClose() } : onClose} />)
    await openAndClose()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Other' })).toHaveFocus())
  })

  it('does not look for a button that has gone', async () => {
    render(<Page kind={kind} removesButton />)
    await openAndClose()
    expect(document.body).toHaveFocus()
  })
})

describe.each([
  ['sheet', Sheet, SheetTrigger, KINDS.sheet],
  ['dialog', Dialog, DialogTrigger, KINDS.dialog],
] as const)('a closed %s with its own trigger', (_kind, Root, Trigger, Content) => {
  const page = (onClose?: () => void) => (
    <>
      <button type="button">Other</button>
      <Root>
        <Trigger>Filters</Trigger>
        <Content onClose={onClose} />
      </Root>
    </>
  )

  it('gives the focus back to the trigger', async () => {
    render(page())
    await openAndClose()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus())
  })

  it('leaves the focus where the page put it', async () => {
    const onClose = vi.fn(() => screen.getByRole('button', { name: 'Other' }).focus())
    render(page(onClose))
    await openAndClose()
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(screen.getByRole('button', { name: 'Other' })).toHaveFocus()
  })
})
