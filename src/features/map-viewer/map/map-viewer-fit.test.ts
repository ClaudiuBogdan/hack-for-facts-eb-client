import { describe, expect, it, vi } from 'vitest'
import { desktopFitPadding, fitPaddingKey, phoneFitPadding, phoneFrameMaxHeight, refitFittedView, shouldRefitToPadding, type RefitTarget } from './map-viewer-fit'

const FRAME = { width: 1200, height: 800 }
const TITLE = { left: 12, top: 12, right: 396, bottom: 112 }
const LEGEND = { left: 12, top: 600, right: 252, bottom: 788 }

describe('desktopFitPadding', () => {
  it('is 24 px on every side up to a 1440 px frame, and 32 px past it', () => {
    expect(desktopFitPadding(1200)).toEqual({ top: 24, right: 24, bottom: 24, left: 24 })
    expect(desktopFitPadding(1440)).toEqual({ top: 24, right: 24, bottom: 24, left: 24 })
    expect(desktopFitPadding(2000)).toEqual({ top: 32, right: 32, bottom: 32, left: 32 })
  })

  it('takes no cards: whatever floats on the map, the padding is the frame width’s alone', () => {
    // Its only input is the frame's width: a card's size, or a details card, cannot change it, and nothing refits for them.
    expect(fitPaddingKey(desktopFitPadding(1200))).toBe(fitPaddingKey(desktopFitPadding(1300)))
  })
})

describe('phoneFitPadding', () => {
  const PHONE = { width: 360, height: 430 }
  const CHIP = { left: 8, top: 8, right: 352, bottom: 52 }
  const PHONE_LEGEND = { left: 8, top: 346, right: 296, bottom: 422 }

  it('keeps a band above for the chip and one below for the legend, and the same margin left and right', () => {
    const padding = phoneFitPadding({ frame: PHONE, head: CHIP, legend: PHONE_LEGEND })
    expect(padding).toEqual({ top: 64, right: 16, bottom: 96, left: 16 })
    // Centred across: the legend's width (it is narrower than the frame) never makes a side band.
    expect(padding.left).toBe(padding.right)
  })

  it('uses the base margin where nothing is shown', () => {
    expect(phoneFitPadding({ frame: PHONE, head: null, legend: { left: 0, top: 0, right: 0, bottom: 0 } })).toEqual({ top: 16, right: 16, bottom: 16, left: 16 })
  })

  it('leaves the map at least 40 % of the height, however large the chip and the legend', () => {
    const padding = phoneFitPadding({ frame: { width: 360, height: 400 }, head: { ...CHIP, bottom: 220 }, legend: { ...PHONE_LEGEND, top: 120 } })
    expect(400 - padding.top - padding.bottom).toBeGreaterThanOrEqual(160)
    expect(padding.left).toBe(padding.right)
  })

  it('is what the phone frame’s height is sized for: Romania between the chip and the legend', () => {
    // 1200 × 800 boxes stand for a large phone-width frame: the title above, the legend below.
    expect(phoneFitPadding({ frame: FRAME, head: TITLE, legend: LEGEND })).toEqual({ top: 124, right: 16, bottom: 212, left: 16 })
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
