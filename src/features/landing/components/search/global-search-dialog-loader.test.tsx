import { useState } from 'react'
import { renderToString } from 'react-dom/server'
import { fireEvent } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@/test/test-utils'

/** How many of the next fetches of the dialog's code fail, as a dropped connection or a removed chunk would. */
const fetches = vi.hoisted(() => ({ failNext: 0 }))
vi.mock('@/lib/quiet-chunk-load', () => ({
  quietImport: <T,>(load: () => Promise<T>) => {
    if (fetches.failNext > 0) {
      fetches.failNext -= 1
      return Promise.reject(new Error('Failed to fetch dynamically imported module'))
    }
    return load()
  },
}))
vi.mock('./global-search-dialog', () => ({
  GlobalSearchDialog: ({ open }: { readonly open: boolean }) => (open ? <div role="dialog">search</div> : null),
}))

type Loader = typeof import('./global-search-dialog-loader').GlobalSearchDialogLoader

/** The dock's button and its search, as the dock holds them. */
function Dock({ Loader }: { readonly Loader: Loader }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-pressed={open} onClick={() => setOpen(true)}>
        search
      </button>
      <Loader open={open} onOpenChange={setOpen} />
    </>
  )
}

describe('GlobalSearchDialogLoader', () => {
  beforeEach(() => {
    // Whether the code has arrived is the document's state: each test starts before it has.
    vi.resetModules()
    fetches.failNext = 0
  })

  it('sends nothing with the server render, and opens the dialog once its code arrives', async () => {
    const { GlobalSearchDialogLoader } = await import('./global-search-dialog-loader')
    expect(renderToString(<GlobalSearchDialogLoader open onOpenChange={() => undefined} />)).toBe('')

    render(<Dock Loader={GlobalSearchDialogLoader} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'search' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('closes on a failed fetch, and the next tap asks again', async () => {
    const { GlobalSearchDialogLoader } = await import('./global-search-dialog-loader')
    // Every fetch fails until the test says otherwise: the idle one and the tap's.
    fetches.failNext = Infinity
    render(<Dock Loader={GlobalSearchDialogLoader} />)
    const button = screen.getByRole('button', { name: 'search' })
    fireEvent.click(button)
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fetches.failNext = 0
    fireEvent.click(button)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})
