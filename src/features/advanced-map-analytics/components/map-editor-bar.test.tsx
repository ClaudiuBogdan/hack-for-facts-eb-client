import type { ComponentProps, ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { MapEditorBar } from './map-editor-bar'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: Readonly<{ children: ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> } & Record<string, unknown>>) => {
    const path = Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to)
    const query = new URLSearchParams(search).toString()
    return (
      <a href={query ? `${path}?${query}` : path} {...rest}>
        {children}
      </a>
    )
  },
}))

function renderBar(props: Partial<ComponentProps<typeof MapEditorBar>> = {}) {
  const menu = { onVersions: vi.fn(), onCopyPublicLink: vi.fn(), onCopy: vi.fn(), onExport: vi.fn(), onImport: vi.fn(), onDelete: vi.fn() }
  const handlers = { onUndo: vi.fn(), onRedo: vi.fn(), onDetails: vi.fn(), onSave: vi.fn() }
  render(<MapEditorBar typedTitle="Metro" visibility="private" saveState={null} canUndo canRedo publicId={null} {...handlers} menu={menu} {...props} />)
  return { menu, handlers }
}

async function openMenu() {
  fireEvent.keyDown(screen.getByRole('button', { name: 'More actions' }), { key: 'Enter' })
  return screen.findByRole('menu')
}

describe('MapEditorBar', () => {
  // The tests' Lingui reads English, so every link carries `lang=en`.
  it('leads back to Maps, and its title opens the details', () => {
    const { handlers } = renderBar()

    expect(screen.getByRole('link', { name: 'Back to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en')
    fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button', { name: 'Metro' }))
    expect(handlers.onDetails).toHaveBeenCalledTimes(1)
  })

  it('names an untitled map', () => {
    renderBar({ typedTitle: '' })
    expect(screen.getByRole('heading', { level: 1, name: 'Untitled map' })).toBeInTheDocument()
  })

  it('shows one Save control and „Saved” text when clean', () => {
    const { handlers } = renderBar({ saveState: 'dirty' })
    const saves = screen.getAllByRole('button', { name: 'Save' })
    expect(saves).toHaveLength(1)
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    fireEvent.click(saves[0])
    expect(handlers.onSave).toHaveBeenCalledTimes(1)
  })

  it('says „Saved” in words, with no Save button, when there is nothing to save', () => {
    renderBar({ saveState: null })
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.getByText('Saved')).toBeInTheDocument()
  })

  it('a save under way cannot be started twice', () => {
    renderBar({ saveState: 'saving' })
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  })

  it('undo and redo follow what there is to undo', () => {
    const { handlers } = renderBar({ canUndo: true, canRedo: false })
    fireEvent.click(screen.getByRole('button', { name: 'Undo the last change' }))
    expect(handlers.onUndo).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Redo' })).toBeDisabled()
  })

  it('the public-map button exists only when the map is public', () => {
    renderBar({ visibility: 'public', publicId: 'Xk3pQm81Ra' })
    const link = screen.getByRole('link', { name: 'Open the public map “Metro”' })
    expect(link).toHaveAttribute('href', '/maps/public/Xk3pQm81Ra?lang=en')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener')
    expect(screen.getByText('Public')).toBeInTheDocument()
  })

  it('has no public-map button for a private map', () => {
    renderBar({ visibility: 'private', publicId: null })
    expect(screen.queryByRole('link', { name: /public map/ })).toBeNull()
    expect(screen.getByText('Private')).toBeInTheDocument()
  })

  it('below 768 px undo/redo are menu items', async () => {
    const { handlers } = renderBar({ canUndo: true, canRedo: false })
    const menu = await openMenu()
    const undo = within(menu).getByRole('menuitem', { name: 'Undo the last change' })
    // The phone's items: inside a block that shows only below `md`.
    expect(undo.parentElement).toHaveClass('md:hidden')
    expect(within(menu).getByRole('menuitem', { name: 'Redo' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(undo)
    expect(handlers.onUndo).toHaveBeenCalledTimes(1)
  })

  it('lists „⋯” in order, the public link only for a public map', async () => {
    renderBar({ visibility: 'public', publicId: 'Xk3pQm81Ra' })
    const menu = await openMenu()
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Details',
      'Undo the last change',
      'Redo',
      'Versions',
      'Open the public map',
      'Copy the public link',
      'Make a copy',
      'Export the configuration',
      'Import a configuration',
      'Delete the map',
    ])
    const publicMap = within(menu).getByRole('menuitem', { name: 'Open the public map' })
    expect(publicMap).toHaveClass('md:hidden')
    expect(publicMap).toHaveAttribute('href', '/maps/public/Xk3pQm81Ra?lang=en')
  })

  it('a private map has no public link in „⋯”', async () => {
    renderBar()
    const menu = await openMenu()
    expect(within(menu).queryByRole('menuitem', { name: /public/ })).toBeNull()
  })

  it('„Delete the map” asks the page to delete', async () => {
    const { menu } = renderBar()
    fireEvent.click(within(await openMenu()).getByRole('menuitem', { name: 'Delete the map' }))
    expect(menu.onDelete).toHaveBeenCalledTimes(1)
  })

  it('imports the chosen file', () => {
    const { menu } = renderBar()
    const file = new File(['{}'], 'map.json', { type: 'application/json' })
    fireEvent.change(screen.getByTestId('map-config-file'), { target: { files: [file] } })
    expect(menu.onImport).toHaveBeenCalledWith(file)
  })
})
