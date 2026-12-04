import { renderToString } from 'react-dom/server'
import { act, fireEvent, render, screen, within } from '@/test/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { readCountyShapesFile, type CountyShapes } from '@/features/statistics/lib/county-shapes'
import storedGeometry from '@/features/statistics/data/county-shapes.json'
import * as viewport from '@/features/statistics/components/uat-map/uat-map-viewport'
import { CountyChoropleth } from './county-choropleth'
import { useCountyReading } from './use-county-reading'

const geometry: CountyShapes = {
  height: 454,
  counties: [
    { code: 'CJ', name: 'Cluj', d: 'M0 0h60v60z', label: [30, 30], room: 20 },
    { code: 'B', name: 'București', d: 'M100 100h3v3z', label: [101, 101], room: 1 },
  ],
}

function MapProbe({ onActivate }: { readonly onActivate?: (code: string) => void }) {
  const reading = useCountyReading()
  return (
    <CountyChoropleth
      geometry={geometry}
      label="Județe"
      reading={reading}
      chosen="CJ"
      onActivate={onActivate}
      countyAt={(code) => (code === 'CJ' ? { name: 'Cluj: 0', fillClass: 'fill-choropleth-5', onDark: true } : { name: 'București: —' })}
      renderReading={(code) => <strong>{code === 'CJ' ? 'Cluj: 0' : 'București: —'}</strong>}
    />
  )
}

describe('CountyChoropleth', () => {
  it('follows the pinned Hub tooltip link after the finger moves beyond the SVG drag threshold', async () => {
    function HubMap() {
      const reading = useCountyReading()
      return (
        <CountyChoropleth variant="hub" geometry={geometry} label="Județe" reading={reading}
          countyAt={(code) => ({ name: code })}
          renderReading={(code, held) => held && <a href={`#county-${code}`}>{code}</a>}
        />
      )
    }
    render(<HubMap />)
    const county = screen.getByRole('img', { name: 'CJ' })
    const start = { pointerType: 'touch', pointerId: 1, clientX: 20, clientY: 20 }
    fireEvent.pointerDown(county, start)
    fireEvent.pointerUp(county, start)
    fireEvent.click(county, { detail: 1 })
    const card = screen.getByRole('group', { name: 'Cluj' })
    const link = within(card).getByRole('link', { name: 'CJ' })
    fireEvent.pointerDown(link, start)
    const end = { ...start, clientX: 28 }
    fireEvent.pointerMove(link, end)
    fireEvent.pointerUp(link, end)
    const originalUrl = window.location.href
    try {
      expect(fireEvent.click(link, { detail: 1 })).toBe(true)
      await vi.waitFor(() => expect(window.location.hash).toBe('#county-CJ'))
      expect(card).not.toHaveAttribute('id')
    } finally {
      window.history.replaceState(null, '', originalUrl)
    }
  })

  it('uses the stored points and room, contrasts labels, and outlines the chosen county while another is focused', () => {
    const { container } = render(<MapProbe onActivate={vi.fn()} />)
    const map = within(screen.getByRole('group', { name: 'Județe' }))
    expect(map.getByText('CJ')).toHaveAttribute('x', '30')
    expect(map.getByText('CJ')).toHaveClass('fill-background')
    expect(map.getByRole('button', { name: 'Cluj: 0' }).querySelector('path')).toHaveClass('fill-choropleth-5')
    expect(map.queryByText('B')).toBeNull()
    const missing = map.getByRole('button', { name: 'București: —' })
    expect(missing.querySelector('path')?.getAttribute('fill')).toMatch(/^url\(#/u)
    act(() => missing.focus())
    expect(map.getByText('B')).toHaveClass('font-bold')
    expect(container.querySelector('[data-county-tooltip]')).toHaveTextContent('București: —')
    expect(container.querySelectorAll('path.pointer-events-none.stroke-foreground')).toHaveLength(2)
    fireEvent.keyDown(missing, { key: 'Escape' })
    expect(container.querySelector('[data-county-tooltip]')).toBeNull()
  })

  it('keeps taps on each side of the stored București–Ilfov boundary in its painted county', () => {
    const width = vi.spyOn(viewport, 'useRenderedWidth').mockReturnValue(360)
    function Probe() {
      const reading = useCountyReading()
      return <CountyChoropleth geometry={readCountyShapesFile(storedGeometry)} minimumTargetPixels={24} label="Județe" reading={reading}
        countyAt={(code) => ({ name: code })} renderReading={(code) => code} />
    }
    try {
      const { container } = render(<Probe />)
      // jsdom has no SVG hit testing. Intersect the rendered straight path segments using the SVG's even-odd fill.
      const ownerAt = (x: number, y: number) => {
        const marks = [...container.querySelectorAll('svg circle, svg [role="img"] path')].reverse()
        const hit = marks.find((mark) => {
          if (mark.tagName === 'circle') return Math.hypot(x - Number(mark.getAttribute('cx')), y - Number(mark.getAttribute('cy'))) <= Number(mark.getAttribute('r'))
          let inside = false
          for (const ring of mark.getAttribute('d')!.split(/z/iu).filter(Boolean)) {
            const vertices = ring.trim().slice(1).split('L').map((pair) => {
              const [px, py] = pair.trim().split(/\s+/u)
              return { x: Number(px), y: Number(py) }
            })
            let previous = vertices[vertices.length - 1]!
            for (const vertex of vertices) {
              if ((vertex.y > y) !== (previous.y > y)) {
                const intersection = vertex.x + (y - vertex.y) * (previous.x - vertex.x) / (previous.y - vertex.y)
                if (x < intersection) inside = !inside
              }
              previous = vertex
            }
          }
          return inside
        })
        return hit?.getAttribute('data-county-hit') ?? hit?.parentElement?.getAttribute('aria-label')
      }
      expect(ownerAt(395.5, 373.9)).toBe('B')
      expect(ownerAt(395.5, 382.9)).toBe('IF')
      expect(container.querySelector('circle[data-county-hit="B"]')).toBeNull()
      // Across the national border there is room to enlarge Giurgiu without taking any neighbour's land.
      expect(ownerAt(403.0, 418.9)).toBe('GR')
      const extension = container.querySelector('circle[data-county-hit="GR"]')!
      fireEvent.pointerDown(extension, { pointerType: 'touch' })
      fireEvent.click(extension, { detail: 1 })
      expect(container.querySelector('[data-county-tooltip="pinned"]')).toHaveTextContent('GR')
    } finally {
      width.mockRestore()
    }
  })

  it('suppresses clicks after a drag back to the starting point or a cancellation, then accepts a stationary tap', () => {
    const activate = vi.fn()
    render(<MapProbe onActivate={activate} />)
    const county = screen.getByRole('button', { name: 'Cluj: 0' })
    const start = { pointerId: 7, pointerType: 'touch', clientX: 20, clientY: 20 }
    fireEvent.pointerDown(county, start)
    fireEvent.pointerMove(county, { ...start, clientX: 35 })
    fireEvent.pointerUp(county, start)
    fireEvent.click(county, { detail: 1 })
    expect(activate).not.toHaveBeenCalled()
    fireEvent.pointerDown(county, start)
    fireEvent.pointerCancel(county, start)
    fireEvent.click(county, { detail: 1 })
    expect(activate).not.toHaveBeenCalled()
    fireEvent.pointerDown(county, start)
    fireEvent.pointerMove(county, { ...start, pointerId: 8, clientX: 80 })
    fireEvent.pointerUp(county, start)
    fireEvent.click(county, { detail: 1 })
    expect(activate).toHaveBeenCalledOnce()
  })

  it('keeps a second finger from rearming a dragged press', () => {
    const activate = vi.fn()
    render(<MapProbe onActivate={activate} />)
    const county = screen.getByRole('button', { name: 'Cluj: 0' })
    const first = { pointerId: 1, pointerType: 'touch', clientX: 20, clientY: 20 }
    const second = { ...first, pointerId: 2 }
    fireEvent.pointerDown(county, first)
    fireEvent.pointerMove(county, { ...first, clientX: 40 })
    fireEvent.pointerDown(county, second)
    fireEvent.pointerUp(county, second)
    fireEvent.pointerUp(county, first)
    fireEvent.click(county, { detail: 1 })
    expect(activate).not.toHaveBeenCalled()
  })

  it('activates once on the first touch, Enter and Space', () => {
    const activate = vi.fn()
    const { container } = render(<MapProbe onActivate={activate} />)
    const county = screen.getByRole('button', { name: 'Cluj: 0' })
    fireEvent.pointerDown(county, { pointerType: 'touch' })
    expect(container.querySelector('[data-county-tooltip]')).toHaveTextContent('Cluj: 0')
    fireEvent.click(county, { detail: 1 })
    fireEvent.keyDown(county, { key: 'Enter' })
    fireEvent.keyDown(county, { key: ' ' })
    expect(activate.mock.calls).toEqual([['CJ', 'pointer'], ['CJ', 'keyboard'], ['CJ', 'keyboard']])
  })

  it('renders the same fitted drawing before hydration with and without a browser', () => {
    const tree = <MapProbe />
    const html = renderToString(tree)
    vi.stubGlobal('window', undefined)
    try {
      expect(renderToString(tree)).toBe(html)
    } finally {
      vi.unstubAllGlobals()
    }
    const container = document.createElement('div')
    container.innerHTML = html
    const county = container.querySelector('[aria-label="Cluj: 0"]')
    const view = render(tree, { container, hydrate: true })
    expect(view.container.querySelector('[aria-label="Cluj: 0"]')).toBe(county)
  })

  it('pins a read-only county on tap and dismisses it with Escape', () => {
    const { container } = render(<MapProbe />)
    const county = screen.getByRole('img', { name: 'Cluj: 0' })
    fireEvent.pointerDown(county, { pointerType: 'touch' })
    fireEvent.click(county, { detail: 1 })
    expect(container.querySelector('[data-county-tooltip="pinned"]')).toHaveTextContent('Cluj: 0')
    fireEvent.keyDown(county, { key: 'Escape' })
    expect(container.querySelector('[data-county-tooltip]')).toBeNull()
  })
})
