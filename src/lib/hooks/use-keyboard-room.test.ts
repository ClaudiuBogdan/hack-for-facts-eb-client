import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { roomBelow, useKeyboardRoom } from './use-keyboard-room'

describe('roomBelow', () => {
  it('is the space from the field to the bottom of the visual viewport', () => {
    expect(roomBelow({ viewportTop: 0, viewportHeight: 844, fieldBottom: 48 })).toBe(796)
  })

  it('counts the visual viewport from where it is panned to', () => {
    expect(roomBelow({ viewportTop: 120, viewportHeight: 315, fieldBottom: 168 })).toBe(267)
  })

  it('takes the gap between the field and its panel off', () => {
    expect(roomBelow({ viewportTop: 0, viewportHeight: 400, fieldBottom: 48, gap: 12 })).toBe(340)
  })

  it('is never negative', () => {
    expect(roomBelow({ viewportTop: 0, viewportHeight: 315, fieldBottom: 400 })).toBe(0)
  })
})

/** A visual viewport the test resizes, as a phone's keyboard does. */
class FakeViewport extends EventTarget {
  height = 844
  offsetTop = 0
}

describe('useKeyboardRoom', () => {
  let viewport: FakeViewport
  let field: HTMLDivElement
  let input: HTMLInputElement
  let phone = true
  let touch = true
  // One ref for the test, as a component holds one: a new object each render would restart the hook's effect.
  let fieldRef: { current: HTMLDivElement | null }

  beforeEach(() => {
    viewport = new FakeViewport()
    vi.stubGlobal('visualViewport', viewport)
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({ matches: phone && (touch || !query.includes('pointer: coarse')), media: query }) as MediaQueryList)
    field = document.createElement('div')
    input = document.createElement('input')
    field.append(input)
    document.body.append(field)
    fieldRef = { current: field }
    field.getBoundingClientRect = () => ({ bottom: 400 }) as DOMRect
    field.scrollIntoView = vi.fn(() => {
      field.getBoundingClientRect = () => ({ bottom: 48 }) as DOMRect
    })
  })

  afterEach(() => {
    field.remove()
    phone = true
    touch = true
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const keyboardOpens = () => act(() => {
    viewport.height = 315
    viewport.dispatchEvent(new Event('resize'))
  })

  it('has no room to give while the field is not focused', () => {
    const { result } = renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    keyboardOpens()
    expect(result.current.room).toBeNull()
    expect(field.scrollIntoView).not.toHaveBeenCalled()
  })

  it('puts the focused field back at the top when the keyboard opens, and gives the panel the room left', () => {
    const { result } = renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    expect(result.current.room).toBe(444)
    keyboardOpens()
    expect(field.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' })
    expect(result.current.room).toBe(267)
  })

  it('leaves the field where it is without `pinToTop`, and still sizes the panel', () => {
    const { result } = renderHook(() => useKeyboardRoom({ fieldRef }))
    act(() => input.focus())
    keyboardOpens()
    expect(field.scrollIntoView).not.toHaveBeenCalled()
    expect(result.current.room).toBe(0)
  })

  it('does not move the field for a small shrink, such as the address bar coming back', () => {
    renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    act(() => {
      viewport.height = 790
      viewport.dispatchEvent(new Event('resize'))
    })
    expect(field.scrollIntoView).not.toHaveBeenCalled()
  })

  it('leaves wider screens to the popup’s own measurement', () => {
    phone = false
    const { result } = renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    keyboardOpens()
    expect(field.scrollIntoView).not.toHaveBeenCalled()
    expect(result.current.room).toBeNull()
  })

  const resizeTo = (height: number) => act(() => {
    viewport.height = height
    viewport.dispatchEvent(new Event('resize'))
  })

  it('pins a keyboard that rises in several small steps, once', () => {
    renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    for (const height of [774, 704, 634, 564, 494]) resizeTo(height)
    expect(field.scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('pins again for a keyboard raised again with the focus kept', () => {
    renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    resizeTo(315)
    resizeTo(844)
    resizeTo(315)
    expect(field.scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('never scrolls the page when a desktop window is made shorter', () => {
    touch = false
    const { result } = renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    keyboardOpens()
    expect(field.scrollIntoView).not.toHaveBeenCalled()
    expect(result.current.room).toBeNull()
  })

  it('gives the room back when the field loses the focus', () => {
    const { result } = renderHook(() => useKeyboardRoom({ fieldRef, pinToTop: true }))
    act(() => input.focus())
    expect(result.current.room).not.toBeNull()
    act(() => input.blur())
    expect(result.current.room).toBeNull()
  })
})
