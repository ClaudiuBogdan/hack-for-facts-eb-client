import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { MapViewerOverlayFrame } from './map-viewer-overlay-frame'
import { EDITORIAL_TEXT_HALO } from './map-viewer-scrim'
import { MapViewerTitleCard, type MapViewerTitleLook } from './map-viewer-title-card'

function card(look: MapViewerTitleLook) {
  return <MapViewerTitleCard look={look} scrim="strong" title="Harta de test" description="Cheltuieli pe locuitor." meta="2025 · RON" onMore={vi.fn()} onOptions={vi.fn()} />
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MapViewerTitleCard', () => {
  it('refined: the h1, the description and the meta line in one card', () => {
    render(card('refined'))
    expect(screen.getByRole('heading', { level: 1, name: 'Harta de test' })).toHaveClass('md:text-lg', 'tracking-tight')
    expect(screen.getByRole('heading', { level: 1, name: 'Harta de test' })).not.toHaveClass(EDITORIAL_TEXT_HALO)
    expect(screen.getByText('2025 · RON')).toBeInTheDocument()
    expect(document.querySelector('[data-title-scrim]')).toBeNull()
  })

  it('editorial: no meta line, and a scrim out of flow that takes no pointer', () => {
    render(card('editorial'))
    expect(screen.getByRole('heading', { level: 1, name: 'Harta de test' })).toHaveClass('md:text-xl', EDITORIAL_TEXT_HALO)
    // The description line carries the same halo; the refined card has none.
    expect(screen.getByText('Cheltuieli pe locuitor.').closest('p')).toHaveClass(EDITORIAL_TEXT_HALO)
    expect(screen.queryByText('2025 · RON')).not.toBeInTheDocument()
    expect(document.querySelector('[data-title-scrim]')).toHaveClass('absolute', 'pointer-events-none', '-z-10')
  })

  it('editorial with scrim „none" (the table view): no scrim element at all', () => {
    render(<MapViewerTitleCard look="editorial" scrim="none" title="Harta de test" description="Cheltuieli pe locuitor." onMore={vi.fn()} onOptions={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Harta de test' })).toBeInTheDocument()
    expect(document.querySelector('[data-title-scrim]')).toBeNull()
  })

  for (const look of ['refined', 'editorial'] as const) {
    it(`${look}: on a phone, a full-width bar with a bottom border, opaque, no card; the options button a 44 px target`, () => {
      render(card(look))
      const block = document.querySelector(`[data-title-look="${look}"]`)!
      const phone = block.className.split(/\s+/u).filter((name) => !name.startsWith('md:'))
      expect(phone).toEqual(expect.arrayContaining(['flex', 'border-b', 'bg-background']))
      for (const name of phone) expect(name).not.toMatch(/^(rounded|shadow|backdrop-blur|ring|bg-background\/|border$|border-border)/u)
      expect(screen.getByRole('button', { name: 'Options' })).toHaveClass('size-11', 'md:hidden')
      expect(screen.getByRole('heading', { level: 1, name: 'Harta de test' })).toHaveClass('truncate')
    })
  }

  it('refined: from md, still the floating card', () => {
    render(card('refined'))
    expect(document.querySelector('[data-title-look="refined"]')).toHaveClass('md:rounded-xl', 'md:border', 'md:bg-background/95', 'md:shadow-sm', 'md:backdrop-blur', 'md:px-4', 'md:py-3')
  })

  it('editorial: from md, no box', () => {
    render(card('editorial'))
    expect(document.querySelector('[data-title-look="editorial"]')).toHaveClass('md:border-0', 'md:bg-transparent', 'md:p-1')
  })

  it('editorial: the scrim is sized from the measured text block', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [width, height] = this.dataset.titleLook ? [400, 104] : [0, 0]
      return { left: 0, top: 0, right: width, bottom: height, width, height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
    })
    render(card('editorial'))
    const scrim = document.querySelector('[data-title-scrim]')
    // The 400 × 104 block, its 12 px inset and the 40 / 28 px fades.
    expect(scrim).toHaveStyle({ width: '452px', height: '144px' })
    // The strong scrim is a flat ground (75 %) under the fading masks, not a gradient box.
    expect(scrim).toHaveClass('bg-background/75')
    expect(scrim).not.toHaveClass('bg-linear-to-br')
  })

  it('editorial: on a phone the text block is what the frame measures, and Romania is kept under it', () => {
    // One measure (the suite's ResizeObserver stand-in gives every element a 1024 × 768 box): the frame, and the head
    // slot as the text block's box; every other slot is empty.
    vi.stubGlobal('ResizeObserver', undefined)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = this.hasAttribute('data-viewer-frame') ? [0, 0, 1200, 800] : this.dataset.slot === 'head' ? [12, 12, 412, 92] : [0, 0, 0, 0]
      const [left = 0, top = 0, right = 0, bottom = 0] = box
      return { left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) } as DOMRect
    })
    render(<MapViewerOverlayFrame head={card('editorial')} body={(layout) => <div data-testid="map" data-padding={JSON.stringify(layout.fitPadding ?? null)} />} />)

    const block = document.querySelector('[data-title-look="editorial"]')
    // In the head slot, in flow: the slot's box is the text block's.
    expect(block?.parentElement).toHaveAttribute('data-slot', 'head')
    expect(block).not.toHaveClass('absolute')
    expect(JSON.parse(screen.getByTestId('map').dataset.padding ?? 'null')).toEqual({ top: 104, right: 16, bottom: 16, left: 16 })
  })
})
