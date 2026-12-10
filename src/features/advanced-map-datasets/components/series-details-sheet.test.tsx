import { useState, type ReactNode } from 'react'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { markPrivateRefused } from '@/features/maps-hub/data/private-lock'
import { SeriesDetailsSheet, type SeriesMetadata } from './series-details-sheet'

let ids = 0
/** A fresh id per test: private locks live at module level. */
const freshId = () => `details-${(ids += 1)}`

const METADATA: SeriesMetadata = { title: '', unit: 'lei', description: '', markdown: '', visibility: 'private' }

/** On a page of the router, as the series page mounts it (its link carries the language). */
async function openSheet(overrides: Partial<Parameters<typeof SeriesDetailsSheet>[0]> = {}) {
  const props = {
    open: true,
    metadata: METADATA,
    saved: null,
    datasetId: null,
    titleError: null,
    onOpenChange: vi.fn(),
    onChange: vi.fn(),
    onEditStart: vi.fn(),
    onEditEnd: vi.fn(),
    ...overrides,
  }
  await openPage(<SeriesDetailsSheet {...props} />)
  return props
}

async function openPage(sheet: ReactNode) {
  const page = () => (
    <>
      <p>the page</p>
      {sheet}
    </>
  )
  const root = createRootRoute({ component: Outlet })
  const series = createRoute({ getParentRoute: () => root, path: 'maps/datasets/editor', component: page })
  const publicPage = createRoute({ getParentRoute: () => root, path: 'maps/datasets/public/$publicId', component: () => <p>public</p> })
  const router = createRouter({ routeTree: root.addChildren([series, publicPage]), history: createMemoryHistory({ initialEntries: ['/maps/datasets/editor?lang=en'] }) })
  render(<RouterProvider router={router} />, { queryClient: createTestQueryClient() })
  await screen.findByRole('dialog', { name: 'Details' })
}

/** The series page's part: the sheet closed, then opened again by Save on an untitled series. */
function SaveUntitled() {
  const [open, setOpen] = useState(true)
  const [titleError, setTitleError] = useState<string | null>(null)
  const noop = () => undefined
  return (
    <>
      <button type="button" onClick={() => setOpen(false)}>
        close it
      </button>
      <button
        type="button"
        onClick={() => {
          setTitleError('Give the series a title.')
          setOpen(true)
        }}
      >
        save untitled
      </button>
      <SeriesDetailsSheet open={open} metadata={METADATA} saved={null} datasetId={null} titleError={titleError} onOpenChange={setOpen} onChange={noop} onEditStart={noop} onEditEnd={noop} />
    </>
  )
}

describe('SeriesDetailsSheet', () => {
  it('Detalii marks the missing title and locks Privată with its reason', async () => {
    const datasetId = freshId()
    const props = await openSheet({ datasetId, titleError: 'Give the series a title.', metadata: { ...METADATA, visibility: 'unlisted' } })
    const title = screen.getByRole('textbox', { name: 'Title' })
    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(title).toHaveAccessibleDescription('Give the series a title.')
    expect(title).toHaveFocus()

    expect(screen.getByRole('radio', { name: /Private/ })).toBeEnabled()
    act(() => markPrivateRefused(datasetId))
    const locked = screen.getByRole('radio', { name: /Private/ })
    expect(locked).toBeDisabled()
    expect(screen.getByText("A public map uses it, so it can't be private.")).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Unlisted/ })).toBeChecked()

    fireEvent.click(screen.getByRole('radio', { name: /Public/ }))
    expect(props.onChange).toHaveBeenCalledWith({ visibility: 'public' })
  })

  it('passes each change up as it is typed, and says when editing starts and ends', async () => {
    const props = await openSheet()
    const unit = screen.getByRole('textbox', { name: 'Unit' })
    fireEvent.focus(unit)
    expect(props.onEditStart).toHaveBeenCalled()
    fireEvent.change(unit, { target: { value: '%' } })
    expect(props.onChange).toHaveBeenCalledWith({ unit: '%' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Description' }), { target: { value: 'Ce măsoară' } })
    expect(props.onChange).toHaveBeenCalledWith({ description: 'Ce măsoară' })
    fireEvent.blur(unit)
    expect(props.onEditEnd).toHaveBeenCalled()
  })

  it('keeps the long text behind one button while it is empty', async () => {
    const props = await openSheet()
    expect(screen.queryByRole('textbox', { name: /Text about the series/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Add a longer text about the series' }))
    const markdown = screen.getByRole('textbox', { name: /Text about the series/ })
    expect(markdown).toHaveFocus()
    fireEvent.change(markdown, { target: { value: '# Despre' } })
    expect(props.onChange).toHaveBeenCalledWith({ markdown: '# Despre' })
  })

  it('shows a saved series’ date and, once shared, its public page with the language', async () => {
    await openSheet({ saved: { createdAt: '2026-11-01T10:00:00Z', publicId: 'p-1' }, datasetId: freshId(), metadata: { ...METADATA, title: 'Sate', markdown: 'Text', visibility: 'public' } })
    expect(screen.getByRole('textbox', { name: /Text about the series/ })).toHaveValue('Text')
    expect(screen.getByText(/^Created/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open the public page/ })).toHaveAttribute('href', '/maps/datasets/public/p-1?lang=en')
  })

  it('a private series has no public page to open', async () => {
    await openSheet({ saved: { createdAt: '2026-11-01T10:00:00Z', publicId: 'p-1' }, datasetId: freshId() })
    expect(screen.queryByRole('link', { name: /Open the public page/ })).toBeNull()
  })

  it('a marked title keeps the cursor, even with the long text opened before', async () => {
    await openPage(<SaveUntitled />)
    fireEvent.click(screen.getByRole('button', { name: 'Add a longer text about the series' }))
    expect(screen.getByRole('textbox', { name: /Text about the series/ })).toHaveFocus()
    fireEvent.click(screen.getByText('close it'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByText('save untitled'))
    const title = await screen.findByRole('textbox', { name: 'Title' })
    await waitFor(() => expect(title).toHaveFocus())
  })

  it('its close button is 44 px on a phone', async () => {
    await openSheet()
    expect(screen.getByRole('button', { name: 'Închide' })).toHaveClass('size-11', 'sm:size-8')
  })

  it('„Done” closes the sheet', async () => {
    const props = await openSheet()
    fireEvent.click(screen.getByRole('button', { name: 'All done' }))
    expect(props.onOpenChange).toHaveBeenCalledWith(false)
  })
})
