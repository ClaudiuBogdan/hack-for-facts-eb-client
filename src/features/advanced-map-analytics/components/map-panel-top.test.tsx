import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { MapPanelFoldedBar, MapPanelTop, useMapPanelFolded } from './map-panel-top'

afterEach(() => window.localStorage.clear())

describe('MapPanelTop', () => {
  it('is the quiet view switch and, from 1024 px, the button that folds the panel', () => {
    const onView = vi.fn()
    const onFold = vi.fn()
    render(<MapPanelTop view="map" onView={onView} warningCount={0} noteCount={0} onOpenWarnings={vi.fn()} panelId="panel" onFold={onFold} />)

    const views = screen.getByRole('group', { name: 'What the page shows' })
    expect(within(views).getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(views).getByRole('button', { name: 'Table' }))
    expect(onView).toHaveBeenCalledWith('table')

    const fold = screen.getByRole('button', { name: 'Hide the panel' })
    expect(fold).toHaveAttribute('aria-controls', 'panel')
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    expect(fold).toHaveClass('hidden', 'lg:inline-flex')
    fireEvent.click(fold)
    expect(onFold).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/about the data/)).toBeNull()
  })

  it('has no fold button where the panel does not fold', () => {
    render(<MapPanelTop view="map" onView={vi.fn()} warningCount={0} noteCount={0} onOpenWarnings={vi.fn()} panelId="panel" />)
    expect(screen.queryByRole('button', { name: 'Hide the panel' })).toBeNull()
  })

  it('shows one amber line for the warnings, which opens them', () => {
    const onOpenWarnings = vi.fn()
    const { rerender } = render(<MapPanelTop view="map" onView={vi.fn()} warningCount={3} noteCount={2} onOpenWarnings={onOpenWarnings} panelId="panel" />)
    fireEvent.click(screen.getByRole('button', { name: '3 warnings about the data' }))
    expect(onOpenWarnings).toHaveBeenCalledTimes(1)

    rerender(<MapPanelTop view="map" onView={vi.fn()} warningCount={1} noteCount={2} onOpenWarnings={onOpenWarnings} panelId="panel" />)
    expect(screen.getByRole('button', { name: '1 warning about the data' })).toBeInTheDocument()
  })

  it('shows a grey line for the notes when nothing is wrong, and none without notes', () => {
    const onOpenWarnings = vi.fn()
    const { rerender } = render(<MapPanelTop view="map" onView={vi.fn()} warningCount={0} noteCount={1} onOpenWarnings={onOpenWarnings} panelId="panel" />)
    const notes = screen.getByRole('button', { name: '1 note about the data' })
    expect(notes).toHaveClass('text-muted-foreground')
    fireEvent.click(notes)
    expect(onOpenWarnings).toHaveBeenCalledTimes(1)

    rerender(<MapPanelTop view="map" onView={vi.fn()} warningCount={0} noteCount={0} onOpenWarnings={onOpenWarnings} panelId="panel" />)
    expect(screen.queryByRole('button', { name: /about the data/ })).toBeNull()
  })
})

describe('MapPanelFoldedBar', () => {
  it('holds „Panel”, which reopens the panel, and the three views', () => {
    const onOpen = vi.fn()
    const onView = vi.fn()
    render(<MapPanelFoldedBar view="analytics" onView={onView} panelId="panel" onOpen={onOpen} />)

    const panel = screen.getByRole('button', { name: 'Panel' })
    expect(panel).toHaveAttribute('aria-controls', 'panel')
    expect(panel).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(panel)
    expect(onOpen).toHaveBeenCalledTimes(1)

    const views = screen.getByRole('group', { name: 'What the page shows' })
    expect(within(views).getByRole('button', { name: 'Analytics' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(views).getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(within(views).getByRole('button', { name: 'Map' }))
    expect(onView).toHaveBeenCalledWith('map')
    // Not on phones.
    expect(screen.getByTestId('map-panel-folded-bar')).toHaveClass('hidden', 'lg:flex')
  })
})

function FoldProbe() {
  const [folded, setFolded] = useMapPanelFolded()
  return (
    <button type="button" onClick={() => setFolded(!folded)}>
      {folded ? 'folded' : 'open'}
    </button>
  )
}

describe('useMapPanelFolded', () => {
  it('renders open on the server and in the first render, whatever the browser remembers', () => {
    window.localStorage.setItem('maps-editor-panel', 'folded')
    expect(
      renderToString(
        <TooltipProvider>
          <FoldProbe />
        </TooltipProvider>,
      ),
    ).toContain('open')
  })

  it('reads the remembered choice once in the browser, and keeps a new one across a remount', () => {
    window.localStorage.setItem('maps-editor-panel', 'folded')
    const first = render(<FoldProbe />)
    expect(screen.getByRole('button')).toHaveTextContent('folded')

    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toHaveTextContent('open')
    expect(window.localStorage.getItem('maps-editor-panel')).toBe('open')
    first.unmount()

    render(<FoldProbe />)
    expect(screen.getByRole('button')).toHaveTextContent('open')
    fireEvent.click(screen.getByRole('button'))
    expect(window.localStorage.getItem('maps-editor-panel')).toBe('folded')
  })
})
