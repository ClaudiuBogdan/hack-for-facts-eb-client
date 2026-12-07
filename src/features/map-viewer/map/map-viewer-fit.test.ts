import { describe, expect, it, vi } from 'vitest'
import { fitPaddingFromCards, fitPaddingKey, phoneFrameMaxHeight, refitFittedView, shouldRefitToPadding, type RefitTarget } from './map-viewer-fit'

const FRAME = { width: 1200, height: 800 }
const TITLE = { left: 12, top: 12, right: 396, bottom: 112 }
const CONTROLS = { left: 900, top: 12, right: 1188, bottom: 52 }
const LEGEND = { left: 12, top: 600, right: 252, bottom: 788 }
const FOOTER = { left: 800, top: 752, right: 1188, bottom: 770 }

describe('fitPaddingFromCards', () => {
  it('is the base margin with no cards', () => {
    expect(fitPaddingFromCards({ frame: FRAME, cards: [] })).toEqual({ top: 16, right: 16, bottom: 16, left: 16 })
  })

  it('keeps each card out of the fitted area along the side that leaves Romania largest', () => {
    // Romania is wide and short: the title and the controls take a band above it, the source line a thin one below, and
    // the tall legend a band to its left (a band below it would cost more height than the left one costs width).
    expect(fitPaddingFromCards({ frame: FRAME, cards: [TITLE, CONTROLS, LEGEND, FOOTER] })).toEqual({ top: 124, right: 16, bottom: 60, left: 264 })
  })

  it('takes a top band for a wide, short card on a wide frame', () => {
    expect(fitPaddingFromCards({ frame: FRAME, cards: [TITLE] })).toEqual({ top: 124, right: 16, bottom: 16, left: 16 })
  })

  it('ignores cards that are hidden (no size) or outside the frame', () => {
    const hidden = { left: 0, top: 0, right: 0, bottom: 0 }
    const outside = { left: 1300, top: 900, right: 1400, bottom: 1000 }
    expect(fitPaddingFromCards({ frame: FRAME, cards: [hidden, outside] })).toEqual({ top: 16, right: 16, bottom: 16, left: 16 })
  })

  it('leaves the map at least 40 % of each axis, however large the cards', () => {
    const phone = { width: 360, height: 400 }
    const tall = { left: 8, top: 8, right: 300, bottom: 380 }
    const padding = fitPaddingFromCards({ frame: phone, cards: [tall, { left: 8, top: 300, right: 352, bottom: 392 }] })
    expect(phone.width - padding.left - padding.right).toBeGreaterThanOrEqual(0.4 * phone.width)
    expect(phone.height - padding.top - padding.bottom).toBeGreaterThanOrEqual(0.4 * phone.height)
  })
})

describe('shouldRefitToPadding', () => {
  const key = fitPaddingKey({ top: 64, right: 16, bottom: 60, left: 408 })

  it('refits a fitted start view to new padding until the reader moves the map', () => {
    expect(shouldRefitToPadding({ userMoved: false, cameraKind: 'bounds', appliedKey: fitPaddingKey(undefined), nextKey: key })).toBe(true)
    expect(shouldRefitToPadding({ userMoved: true, cameraKind: 'bounds', appliedKey: fitPaddingKey(undefined), nextKey: key })).toBe(false)
  })

  it('does not refit to the padding it already has, nor a saved centre and zoom', () => {
    expect(shouldRefitToPadding({ userMoved: false, cameraKind: 'bounds', appliedKey: key, nextKey: key })).toBe(false)
    expect(shouldRefitToPadding({ userMoved: false, cameraKind: 'camera', appliedKey: fitPaddingKey(undefined), nextKey: key })).toBe(false)
  })
})

describe('refitFittedView', () => {
  type Box = [[number, number], [number, number]]
  const ROMANIA: Box = [[20.2, 43.6], [29.7, 48.3]]
  const OUTER: Box = [[18, 42], [32, 50]]
  const PADDING = { top: 124, right: 16, bottom: 60, left: 264 }

  /** A map whose frame the test resizes: MapLibre fires `resize`, and the page's handler refits. */
  function fakeMap() {
    const calls: string[] = []
    const map: RefitTarget<Box> = {
      setMaxBounds: vi.fn((bounds: Box | null) => calls.push(bounds ? 'max' : 'unbound')),
      fitBounds: vi.fn(() => calls.push('fit')),
      getBounds: () => ({ extend: (other: Box) => other }),
    }
    return { map, calls }
  }

  it('fits a fitted view again when the frame is resized before the reader moves the map, max bounds lifted around the fit', () => {
    const { map, calls } = fakeMap()
    const onResize = () => refitFittedView({ map, camera: { kind: 'bounds', bounds: ROMANIA }, padding: PADDING, userMoved: false, outer: OUTER })
    // The frame settles at its final height: two resizes, each refitted to the frame as it is then.
    expect(onResize()).toBe(true)
    expect(onResize()).toBe(true)
    expect(map.fitBounds).toHaveBeenCalledTimes(2)
    expect(map.fitBounds).toHaveBeenLastCalledWith(ROMANIA, { padding: PADDING, animate: false })
    expect(calls).toEqual(['unbound', 'fit', 'max', 'unbound', 'fit', 'max'])
  })

  it('leaves the view alone once the reader has moved the map, and for a saved centre and zoom', () => {
    const { map } = fakeMap()
    expect(refitFittedView({ map, camera: { kind: 'bounds', bounds: ROMANIA }, padding: 16, userMoved: true, outer: OUTER })).toBe(false)
    expect(refitFittedView({ map, camera: { kind: 'camera' }, padding: 16, userMoved: false, outer: OUTER })).toBe(false)
    expect(map.fitBounds).not.toHaveBeenCalled()
    expect(map.setMaxBounds).not.toHaveBeenCalled()
  })
})

describe('phoneFrameMaxHeight', () => {
  it('is three quarters of the width for Romania, plus the chip, the legend and their margins', () => {
    // 360 × 0.75 = 270, + 44 + 76 + 40.
    expect(phoneFrameMaxHeight({ width: 360, headHeight: 44, legendHeight: 76 })).toBe(430)
  })

  it('is never under 360', () => {
    expect(phoneFrameMaxHeight({ width: 280, headHeight: 0, legendHeight: 0 })).toBe(360)
  })
})
