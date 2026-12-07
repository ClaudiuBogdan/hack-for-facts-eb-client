import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { createMapViewerZoomHandle } from '../map/map-viewer-zoom'
import { MapViewerZoomControls } from './map-viewer-zoom-controls'

function setup(state = { ready: true, canZoomIn: true, canZoomOut: true, canReset: true }) {
  const handle = createMapViewerZoomHandle()
  const target = { zoomIn: vi.fn(), zoomOut: vi.fn(), reset: vi.fn(), settle: vi.fn() }
  handle.attach(target)
  handle.publish(state)
  const onReset = vi.fn()
  render(<MapViewerZoomControls handle={handle} onReset={onReset} />)
  return { handle, target, onReset }
}

const zoomIn = () => screen.getByRole('button', { name: 'Zoom in' })
const zoomOut = () => screen.getByRole('button', { name: 'Zoom out' })
const reset = () => screen.getByRole('button', { name: 'Show the whole country' })

describe('MapViewerZoomControls', () => {
  it('has zoom in, zoom out and the whole country, in that order, in one group', () => {
    setup()
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Zoom in', 'Zoom out', 'Show the whole country'])
    expect(new Set(buttons.map((button) => button.parentElement)).size).toBe(1)
    expect(buttons[0]?.parentElement).toHaveClass('border', 'border-border', 'bg-background', 'shadow-sm')
  })

  it('is 40 px a button on a phone and 32 px from md', () => {
    setup()
    expect(zoomIn()).toHaveClass('size-10', 'md:size-8', 'rounded-none')
  })

  it('zooms the map in and out with the click', () => {
    const { target } = setup()
    fireEvent.click(zoomIn())
    fireEvent.click(zoomOut())
    expect(target.zoomIn).toHaveBeenCalledWith(expect.any(MouseEvent))
    expect(target.zoomOut).toHaveBeenCalledWith(expect.any(MouseEvent))
  })

  it('turns a zoom button off at the map’s limit, keeping it focusable', () => {
    const { target } = setup({ ready: true, canZoomIn: false, canZoomOut: true, canReset: true })
    expect(zoomIn()).toHaveAttribute('aria-disabled', 'true')
    expect(zoomIn()).not.toBeDisabled()
    expect(zoomOut()).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(zoomIn())
    expect(target.zoomIn).not.toHaveBeenCalled()
  })

  it('is inert until the map attaches itself', () => {
    const handle = createMapViewerZoomHandle()
    render(<MapViewerZoomControls handle={handle} />)
    for (const button of [zoomIn(), zoomOut(), reset()]) expect(button).toHaveAttribute('aria-disabled', 'true')
  })

  it('resets the map, then lets the page clear the view it wrote', () => {
    const { target, onReset } = setup()
    fireEvent.click(reset())
    expect(target.reset).toHaveBeenCalledTimes(1)
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(target.reset.mock.invocationCallOrder[0]).toBeLessThan(onReset.mock.invocationCallOrder[0] ?? 0)
  })

  it('has reset off at the whole-country fit and on after a move', () => {
    const { handle, onReset } = setup({ ready: true, canZoomIn: true, canZoomOut: true, canReset: false })
    expect(reset()).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(reset())
    expect(onReset).not.toHaveBeenCalled()
    act(() => handle.publish({ ready: true, canZoomIn: true, canZoomOut: true, canReset: true }))
    expect(reset()).toHaveAttribute('aria-disabled', 'false')
  })
})
