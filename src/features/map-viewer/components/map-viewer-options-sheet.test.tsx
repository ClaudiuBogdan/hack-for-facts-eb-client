import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import { MapViewerOptionsSheet } from './map-viewer-options-sheet'

describe('MapViewerOptionsSheet', () => {
  it('caps its height and scrolls its body, the title row and the close button staying above it', () => {
    render(
      <MapViewerOptionsSheet open onOpenChange={vi.fn()} title="Harta de test">
        <p>Descriere lungă</p>
      </MapViewerOptionsSheet>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Harta de test' })
    expect(dialog).toHaveClass('flex', 'flex-col', 'max-h-[85dvh]')
    expect(dialog).not.toHaveClass('overflow-y-auto')

    const body = dialog.querySelector('[data-sheet-body]')
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto')
    expect(body).toContainElement(screen.getByText('Descriere lungă'))

    const heading = within(dialog).getByRole('heading', { name: 'Harta de test' })
    const close = within(dialog).getByRole('button', { name: 'Close' })
    expect(body).not.toContainElement(heading)
    expect(body).not.toContainElement(close)
  })
})
