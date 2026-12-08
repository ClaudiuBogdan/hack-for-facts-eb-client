import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { COLUMN_BOX, COLUMN_INSET, CONTROLS_IN_COLUMN, HEAD_IN_COLUMN, MapViewerOverlayFrame, type MapViewerOverlayLayout } from './map-viewer-overlay-frame'

/** Boxes by slot, as a 1200 × 800 desktop frame would lay them out. */
const BOXES: Record<string, [number, number, number, number]> = {
  frame: [0, 0, 1200, 800],
  head: [12, 12, 396, 112],
  controls: [900, 12, 1188, 52],
  legend: [12, 600, 252, 788],
  footer: [800, 752, 1188, 770],
}

function mockBoxes() {
  // One measure, from these boxes: the suite's ResizeObserver stand-in gives every observed element a 1024 × 768 box.
  vi.stubGlobal('ResizeObserver', undefined)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const name = this.hasAttribute('data-viewer-frame') ? 'frame' : (this.dataset.slot ?? '')
    const [left, top, right, bottom] = BOXES[name] ?? [0, 0, 0, 0]
    return { left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) } as DOMRect
  })
}

/** From md: the suite's matchMedia matches nothing (a phone) unless told otherwise. */
function wide() {
  // A stub, not a spy: the suite's matchMedia is itself a mock, which `restoreAllMocks` does not put back.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(min-width: 768px)', media: query }) as MediaQueryList)
}

function Body({ view, layout }: Readonly<{ view: 'map' | 'table'; layout: MapViewerOverlayLayout }>) {
  return view === 'map' ? <div data-testid="map" data-padding={JSON.stringify(layout.fitPadding ?? null)} /> : <div data-testid="table" style={{ paddingTop: layout.topClear }} />
}

function frame(view: 'map' | 'table', details?: boolean) {
  return (
    <MapViewerOverlayFrame
      body={(layout) => <Body view={view} layout={layout} />}
      head={<h1>Harta de test</h1>}
      controls={<button type="button">Map | Table</button>}
      details={details ? <aside aria-label="Cluj-Napoca" /> : undefined}
      legend={<p>Legend</p>}
      footer={<p>Source</p>}
    />
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MapViewerOverlayFrame', () => {
  it('keeps the head and the controls in the same place, the same nodes, in the map and the table view', () => {
    const { rerender } = render(frame('map'))
    const title = screen.getByRole('heading', { name: 'Harta de test' })
    const controls = screen.getByRole('button', { name: 'Map | Table' })
    const slot = controls.closest('[data-slot="controls"]')
    expect(screen.getByTestId('map').closest('[data-slot="body"]')).not.toBeNull()
    expect(controls.closest('[data-slot="body"]')).toBeNull()
    expect(slot?.parentElement).toHaveClass('absolute', 'top-3', 'right-3')

    rerender(frame('table'))
    expect(screen.getByTestId('table').closest('[data-slot="body"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Map | Table' })).toBe(controls)
    expect(screen.getByRole('heading', { name: 'Harta de test' })).toBe(title)
    expect(controls.closest('[data-slot="controls"]')).toBe(slot)
  })

  it('from md, centres Romania in the whole frame: the same padding on every side, whatever the cards measure', () => {
    mockBoxes()
    wide()
    const { rerender } = render(frame('map'))
    expect(JSON.parse(screen.getByTestId('map').dataset.padding ?? 'null')).toEqual({ top: 24, right: 24, bottom: 24, left: 24 })
    rerender(frame('table'))
    // The table still starts under the top cards.
    expect(screen.getByTestId('table')).toHaveStyle({ paddingTop: '124px' })
  })

  it('below md, keeps Romania between the chip and the legend, centred across', () => {
    mockBoxes()
    render(frame('map'))
    expect(JSON.parse(screen.getByTestId('map').dataset.padding ?? 'null')).toEqual({ top: 124, right: 16, bottom: 212, left: 16 })
  })

  it('puts the details under the controls, and opening them does not change the fit padding', () => {
    mockBoxes()
    wide()
    const { rerender } = render(frame('map'))
    const before = screen.getByTestId('map').dataset.padding
    rerender(frame('map', true))
    const details = screen.getByRole('complementary', { name: 'Cluj-Napoca' })
    expect(details.closest('[data-slot="details"]')?.previousElementSibling).toHaveAttribute('data-slot', 'controls')
    expect(screen.getByTestId('map').dataset.padding).toBe(before)
  })

  it('opens the settings panel over the map: no refit, the same map node, the controls left of it, the details not beside it', () => {
    mockBoxes()
    wide()
    const withPanel = (panel: boolean) => (
      <MapViewerOverlayFrame
        body={(layout) => <Body view="map" layout={layout} />}
        head={<h1>Harta de test</h1>}
        controls={<button type="button">Map | Table</button>}
        details={<aside aria-label="Cluj-Napoca" />}
        panel={panel ? <aside aria-label="Map settings" /> : undefined}
      />
    )
    const { rerender } = render(withPanel(false))
    const map = screen.getByTestId('map')
    const before = map.dataset.padding
    const column = document.querySelector('[data-slot="right"]')
    expect(column).not.toHaveClass('md:right-93')

    rerender(withPanel(true))
    const panel = screen.getByRole('complementary', { name: 'Map settings' }).closest('[data-slot="panel"]')
    expect(panel).toHaveClass('absolute', 'inset-y-0', 'right-0', 'w-90', 'hidden', 'md:flex')
    expect(panel?.closest('[data-slot="body"]')).toBeNull()
    expect(screen.getByTestId('map')).toBe(map)
    expect(map.dataset.padding).toBe(before)
    expect(column).toHaveClass('md:right-93')
    // The page shows the details inside the panel; the frame never puts them beside it.
    expect(screen.queryByRole('complementary', { name: 'Cluj-Napoca' })).toBeNull()

    rerender(withPanel(false))
    expect(screen.getByRole('complementary', { name: 'Cluj-Napoca' })).toBeInTheDocument()
    expect(map.dataset.padding).toBe(before)
  })

  it('on a phone, takes the height the page gives it: no measured cap, the chip at the top, the legend pinned to the bottom', () => {
    // Nothing measured goes into the frame's own height: the server's HTML has it, and hydration never changes it.
    render(frame('map'))
    const root = document.querySelector('[data-viewer-frame]') as HTMLElement
    expect(root.style.maxHeight).toBe('')
    expect(root.querySelector('[data-slot="phone-map-room"]')).toBeNull()
    // The head is a bar across the frame's top, edge to edge; from `md` the card in the top-left corner again.
    const head = root.querySelector('[data-slot="head"]')
    expect(head).toHaveClass('absolute', 'top-0', 'right-0', 'left-0', 'md:top-3', 'md:left-3', 'md:right-auto')
    expect(head).not.toHaveClass('top-2')
    expect(head).not.toHaveClass('left-2')
    expect(head?.className).not.toMatch(/(^|\s)max-w-\[calc\(100%-1rem\)\]/u)
    expect(root.querySelector('[data-slot="legend"]')?.parentElement).toHaveClass('absolute', 'bottom-2', 'left-2')
  })
})

describe('MapViewerOverlayFrame column (the Analysis view)', () => {
  const inColumn = ({ column = true, details = false, panel = false } = {}) => (
    <MapViewerOverlayFrame
      column={column}
      body={(layout) => <Body view="table" layout={layout} />}
      head={<h1>Harta de test</h1>}
      controls={<button type="button">Map | Table</button>}
      details={details ? <aside aria-label="Cluj-Napoca" /> : undefined}
      panel={panel ? <aside aria-label="Map settings" /> : undefined}
    />
  )
  const root = () => document.querySelector('[data-viewer-frame]')
  const head = () => document.querySelector('[data-slot="head"]')
  const right = () => document.querySelector('[data-slot="right"]')

  it('from md, puts the title on the column’s left edge and the controls on its right edge, the same nodes as in the other views', () => {
    const { rerender } = render(inColumn({ column: false }))
    const title = screen.getByRole('heading', { name: 'Harta de test' })
    const controls = screen.getByRole('button', { name: 'Map | Table' })
    expect(head()).toHaveClass('md:left-3')
    expect(head()).not.toHaveClass(HEAD_IN_COLUMN)
    expect(right()).not.toHaveClass(CONTROLS_IN_COLUMN)

    rerender(inColumn())
    expect(root()).toHaveClass('[--column-reserve:0px]', COLUMN_INSET)
    // The h1's left edge, not the slot's, on the column's: the editorial block's own 4 px padding taken back.
    expect(head()).toHaveClass(HEAD_IN_COLUMN)
    expect(head()).not.toHaveClass('md:left-3')
    expect(right()).toHaveClass(CONTROLS_IN_COLUMN, 'top-3')
    expect(screen.getByRole('heading', { name: 'Harta de test' })).toBe(title)
    expect(screen.getByRole('button', { name: 'Map | Table' })).toBe(controls)
  })

  it('with the settings panel open, keeps the column and the controls left of the panel, through the reserve alone', () => {
    render(inColumn({ panel: true }))
    expect(root()).toHaveClass('md:[--column-reserve:23.25rem]')
    expect(right()).toHaveClass(CONTROLS_IN_COLUMN)
    expect(right()).not.toHaveClass('md:right-93')
  })

  it('with the details card, leaves the controls above it on the frame’s right and keeps the column clear of it from lg', () => {
    render(inColumn({ details: true }))
    expect(root()).toHaveClass('lg:[--column-reserve:24rem]')
    expect(root()).not.toHaveClass('md:[--column-reserve:23.25rem]')
    expect(right()).toHaveClass('right-3')
    expect(right()).not.toHaveClass(CONTROLS_IN_COLUMN)
    expect(screen.getByRole('complementary', { name: 'Cluj-Napoca' }).closest('[data-slot="details"]')?.previousElementSibling).toHaveAttribute('data-slot', 'controls')
  })

  it('changes nothing below md: the phone’s bar across the top', () => {
    render(inColumn())
    expect(head()).toHaveClass('absolute', 'top-0', 'right-0', 'left-0')
    for (const name of [...(head()?.classList ?? []), ...(right()?.classList ?? [])]) if (/column/u.test(name)) expect(name).toMatch(/^md:/u)
    expect(COLUMN_BOX.split(' ').every((name) => name.startsWith('md:'))).toBe(true)
  })
})

describe('MapViewerOverlayFrame zoom buttons', () => {
  const withZoom = ({ panel = false, zoom = true } = {}) => (
    <MapViewerOverlayFrame
      body={(layout) => <Body view="map" layout={layout} />}
      head={<h1>Harta de test</h1>}
      controls={<button type="button">Map | Table</button>}
      details={<aside aria-label="Cluj-Napoca" />}
      panel={panel ? <aside aria-label="Map settings" /> : undefined}
      legend={<p>Legend</p>}
      zoom={zoom ? <button type="button">Zoom in</button> : undefined}
    />
  )
  const zoomSlot = () => screen.getByRole('button', { name: 'Zoom in' }).closest('[data-slot="zoom"]')

  it('puts them on the right edge, 12 px in, 72 px up from md and just above the legend on a phone', () => {
    render(withZoom())
    const slot = zoomSlot()
    const stack = slot?.parentElement
    expect(slot?.closest('[data-slot="body"]')).toBeNull()
    // One stack with the legend: on a phone a column, the buttons first (above), at its right end, 8 + 4 px in.
    expect(stack).toHaveClass('absolute', 'right-2', 'bottom-2', 'flex-col', 'items-end', 'md:right-3', 'md:bottom-3', 'md:flex-row-reverse')
    expect(slot).toHaveClass('mr-1', 'md:mr-0', 'md:mb-15')
    expect(stack?.querySelector('[data-slot="legend"]')).not.toBeNull()
    // The legend's own box (the phone's fit reads it) does not hold them.
    expect(slot?.closest('[data-slot="legend"]')).toBeNull()
  })

  it('moves them left with the settings panel, as the top controls', () => {
    const { rerender } = render(withZoom())
    expect(zoomSlot()?.parentElement).not.toHaveClass('md:right-93')
    rerender(withZoom({ panel: true }))
    expect(zoomSlot()?.parentElement).toHaveClass('md:right-93')
    expect(document.querySelector('[data-slot="right"]')).toHaveClass('md:right-93')
  })

  it('stops the details above them', () => {
    const { rerender } = render(withZoom())
    expect(document.querySelector('[data-slot="right"]')).toHaveClass('bottom-45')
    expect(document.querySelector('[data-slot="right"]')).not.toHaveClass('bottom-14')
    rerender(withZoom({ zoom: false }))
    expect(document.querySelector('[data-slot="right"]')).toHaveClass('bottom-14')
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull()
  })
})
