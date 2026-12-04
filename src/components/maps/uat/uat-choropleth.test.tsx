import { renderToString } from 'react-dom/server'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { UatChoropleth } from './uat-choropleth'
import type { UatMapGeometry } from './uat-map-geometry'
import * as hits from './use-uat-hit-test'
import * as viewport from './uat-map-viewport'

const path = 'M0 0l100 0 0 100-100 0z'
const geometry: UatMapGeometry = {
  source: 'synthetic', width: 200, height: 100, county: ['CJ'], counties: { CJ: [0, 0, 100, 100] },
  siruta: ['1'], name: ['Exemplu'], kind: ['comuna'], labels: [50, 50, 50], paths: [path], countyBorders: '', outline: path,
}
function drawing(onCounty = vi.fn(), county?: string) {
  return <UatChoropleth geometry={geometry} label="Localități" controls={null} county={county} onCounty={onCounty}
    layers={[{ key: 'one', fill: 'fill-choropleth-2', opacity: 1, d: path }]} valueAt={() => '34,75%'} nameAt={() => 'Exemplu'}
    renderReading={(_, pinned) => pinned ? <a href="/alegeri/loc/1">Pagina localității →</a> : <p>34,75%</p>} />
}
afterEach(() => vi.restoreAllMocks())

it('hydrates the server drawing in place before measuring its labels', () => {
  const platform = vi.spyOn(navigator, 'platform', 'get')
  const tree = drawing()
  const html = renderToString(tree)
  vi.stubGlobal('window', undefined)
  try {
    expect(renderToString(tree)).toBe(html)
  } finally {
    vi.unstubAllGlobals()
  }
  const container = document.createElement('div')
  container.innerHTML = html
  const path = container.querySelector('g > path')
  expect(path).not.toBeNull()
  render(tree, { container, hydrate: true })
  expect(container.querySelector('g > path')).toBe(path)
  expect(platform).not.toHaveBeenCalled()
})

it.each([
  ['MacIntel', '⌘'],
  ['iPad', '⌘'],
  ['Win32', 'Ctrl'],
  ['Linux x86_64', 'Ctrl'],
])('shows the %s scroll hint in a click-through pill until the wheel hint expires', (platform, key) => {
  vi.useFakeTimers()
  try {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)
    vi.spyOn(hits, 'useUatHitTest').mockReturnValue({ at: () => 0, prepare: vi.fn() })
    const choose = vi.fn()
    render(drawing(choose))
    const svg = screen.getByRole('img', { name: 'Localități' })
    expect(screen.queryByRole('status')).toBeNull()
    expect(fireEvent.wheel(svg, { deltaY: 100 })).toBe(true)

    const pill = screen.getByText(`Folosește ${key} + scroll pentru zoom pe hartă`)
    expect(screen.getByRole('status')).toContainElement(pill)
    expect(pill).toHaveClass('rounded-full', 'border', 'bg-background/95', 'px-4', 'py-1.5', 'text-center', 'text-sm', 'leading-snug', 'text-foreground', 'shadow-sm')
    const layer = pill.parentElement!
    expect(layer).toHaveClass('pointer-events-none', 'absolute', 'inset-0', 'flex', 'items-center', 'justify-center')
    expect(layer.className).not.toMatch(/\bbg-/u)
    expect(svg).toBeVisible()
    fireEvent.click(svg, { clientX: 10, clientY: 10 })
    expect(choose).toHaveBeenCalledWith('CJ')

    act(() => vi.advanceTimersByTime(1400))
    expect(screen.queryByRole('status')).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

it('frames a county at national extent, then manages focus when a click pins the locality', () => {
  vi.spyOn(hits, 'useUatHitTest').mockReturnValue({ at: () => 0, prepare: vi.fn() })
  const choose = vi.fn()
  const national = render(drawing(choose))
  let svg = screen.getByRole('img', { name: 'Localități' })
  fireEvent.click(svg, { clientX: 10, clientY: 10 })
  expect(choose).toHaveBeenCalledWith('CJ')
  national.unmount()

  const { container } = render(drawing(choose, 'CJ'))
  svg = screen.getByRole('img')
  fireEvent.pointerMove(svg, { pointerType: 'mouse', clientX: 10, clientY: 10 })
  expect(container.querySelector('[data-uat-tooltip="hover"]')).toHaveTextContent('34,75%')
  fireEvent.click(svg, { clientX: 10, clientY: 10 })
  const link = screen.getByRole('link')
  expect(link).toHaveFocus()
  fireEvent.pointerDown(link)
  expect(link).toBeInTheDocument()
  fireEvent.keyDown(link, { key: 'Escape' })
  expect(svg).toHaveFocus()
  expect(container.querySelector('[data-uat-tooltip]')).toBeNull()

  for (const pointerType of ['mouse', 'pen']) {
    fireEvent.pointerDown(svg, { pointerType, button: 0, buttons: 1, clientX: 3, clientY: 3 })
    fireEvent.pointerMove(svg, { pointerType, buttons: 1, clientX: 18, clientY: 3 })
    fireEvent.pointerUp(svg, { pointerType, buttons: 0, clientX: 18, clientY: 3 })
    fireEvent.click(svg, { clientX: 18, clientY: 3 })
    expect(container.querySelector('[data-uat-tooltip="pinned"]')).toBeNull()
  }
})

it('shows only the fitted name in the county frame and adds the complete value after zooming in', async () => {
  vi.spyOn(viewport, 'useRenderedWidth').mockReturnValue(500)
  const { container } = render(drawing(vi.fn(), 'CJ'))
  expect(container.querySelector('svg text')).toHaveTextContent(/^Exemplu$/u)
  fireEvent.click(screen.getByRole('button', { name: 'Apropie' }))
  await waitFor(() => expect(container.querySelector('svg text')).toHaveTextContent(/^Exemplu · 34,75%$/u))
})
