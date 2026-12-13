import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { currentReaderInput, isActivation, readerInputSettled, trackReaderInput } from './reader-input'

// jsdom never marks an event trusted; the tracker takes the test's word for it.
const TRUSTED = 'data-trusted'
const trusted = (event: Event) => (event as Event & { [TRUSTED]?: boolean })[TRUSTED] === true

function fire(event: Event, isTrusted = true): void {
  Object.assign(event, { [TRUSTED]: isTrusted })
  window.dispatchEvent(event)
}
const press = (key: string, code = key, init: KeyboardEventInit = {}) => fire(new KeyboardEvent('keydown', { key, code, ...init }))
const release = (key: string, code = key) => fire(new KeyboardEvent('keyup', { key, code }))

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

/** Whether the promise has settled by now, without waiting for it. */
async function hasSettled(promise: Promise<unknown>): Promise<boolean> {
  let settled = false
  void promise.then(() => {
    settled = true
  })
  await vi.advanceTimersByTimeAsync(0)
  return settled
}

/** Let a painted frame go by, and the task after it (a zero-delay timer set inside a fake frame needs the clock to move). */
async function paintFrame(): Promise<void> {
  // The frame is asked for in a promise callback: let those run first.
  await vi.advanceTimersByTimeAsync(0)
  vi.advanceTimersToNextFrame()
  await vi.advanceTimersByTimeAsync(1)
}

let stop: () => void

beforeEach(() => {
  vi.useFakeTimers()
  stop = trackReaderInput({ target: window, isTrusted: trusted })
})

afterEach(async () => {
  stop()
  // Nothing a test started may outlive it: run every timer and frame still due, and what their promises start, on the
  // fake clock. One left for the real clock ran after the test's document was gone ("document is not defined", CI,
  // 11 Dec 2026).
  await vi.runAllTimersAsync()
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('currentReaderInput', () => {
  it('is nothing while no input is being answered', () => {
    expect(currentReaderInput()).toBeNull()
  })

  it('names the trusted press being answered, until the task after it', () => {
    fire(new PointerEvent('pointerdown'))
    expect(currentReaderInput()).toEqual({ type: 'pointerdown' })
    vi.advanceTimersByTime(0)
    expect(currentReaderInput()).toBeNull()
  })

  it('ignores events a script dispatched', () => {
    fire(new MouseEvent('click'), false)
    expect(currentReaderInput()).toBeNull()
  })

  it('keeps the key whose press set off a click, as Enter on a link or a list option does', () => {
    press('Enter')
    fire(new MouseEvent('click'))
    expect(currentReaderInput()).toEqual({ type: 'keydown', key: 'Enter', code: 'Enter', repeat: false })
  })

  it('does not count typing in a text field, where only Enter may follow a link', () => {
    const field = document.body.appendChild(document.createElement('input'))
    const typeIn = (key: string) => {
      field.dispatchEvent(Object.assign(new KeyboardEvent('keydown', { key, code: `Key${key}`, bubbles: true }), { [TRUSTED]: true }))
    }
    typeIn('a')
    expect(currentReaderInput()).toBeNull()
    field.dispatchEvent(Object.assign(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }), { [TRUSTED]: true }))
    expect(currentReaderInput()).toMatchObject({ type: 'keydown', key: 'Enter' })
    field.remove()
  })

  it('does not count a key that commits an input method’s text', () => {
    press('Enter', 'Enter', { isComposing: true })
    expect(currentReaderInput()).toBeNull()
  })

  it('does not count a modifier key on its own', () => {
    press('Shift', 'ShiftLeft')
    expect(currentReaderInput()).toBeNull()
  })
})

describe('isActivation', () => {
  it('is a press, a click, Enter or Space; not Tab or an arrow', () => {
    expect(isActivation({ type: 'pointerdown' })).toBe(true)
    expect(isActivation({ type: 'click' })).toBe(true)
    expect(isActivation({ type: 'keydown', key: 'Enter', code: 'Enter', repeat: false })).toBe(true)
    expect(isActivation({ type: 'keydown', key: ' ', code: 'Space', repeat: false })).toBe(true)
    expect(isActivation({ type: 'keydown', key: 'Tab', code: 'Tab', repeat: false })).toBe(false)
    expect(isActivation({ type: 'keydown', key: 'ArrowDown', code: 'ArrowDown', repeat: false })).toBe(false)
    expect(isActivation(null)).toBe(false)
  })
})

describe('readerInputSettled', () => {
  it('waits for a painted frame after a click', async () => {
    fire(new MouseEvent('click'))
    const settled = readerInputSettled(currentReaderInput()!)
    expect(await hasSettled(settled)).toBe(false)
    await paintFrame()
    expect(await hasSettled(settled)).toBe(true)
  })

  it('waits for the pressed key to come up, then a frame', async () => {
    press('Enter')
    const settled = readerInputSettled(currentReaderInput()!)
    await paintFrame()
    expect(await hasSettled(settled)).toBe(false)
    release('Enter')
    expect(await hasSettled(settled)).toBe(false)
    await paintFrame()
    expect(await hasSettled(settled)).toBe(true)
  })

  it('stops waiting for a key held longer than half a second', async () => {
    press('Enter')
    const settled = readerInputSettled(currentReaderInput()!)
    await vi.advanceTimersByTimeAsync(499)
    expect(await hasSettled(settled)).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await paintFrame()
    expect(await hasSettled(settled)).toBe(true)
  })

  it('does not wait for the release of a key held down and repeating', async () => {
    press('ArrowRight', 'ArrowRight', { repeat: true })
    const settled = readerInputSettled(currentReaderInput()!)
    await paintFrame()
    expect(await hasSettled(settled)).toBe(true)
  })

  it('does not wait for a key that came up while the window lost the focus', async () => {
    press('Enter')
    const settled = readerInputSettled(currentReaderInput()!)
    fire(new FocusEvent('blur'))
    await paintFrame()
    expect(await hasSettled(settled)).toBe(true)
  })

  it('keeps waiting for the key when the focus moves inside the page, as Enter on a search result moves it', async () => {
    press('Enter')
    const settled = readerInputSettled(currentReaderInput()!)
    const field = document.body.appendChild(document.createElement('input'))
    field.dispatchEvent(new FocusEvent('blur'))
    await paintFrame()
    expect(await hasSettled(settled)).toBe(false)
    field.remove()
  })

  it('waits for the release of Enter and Space only: an arrow’s change shows at the press', async () => {
    press('ArrowRight')
    const settled = readerInputSettled(currentReaderInput()!)
    await paintFrame()
    expect(await hasSettled(settled)).toBe(true)
  })

  it('settles at once in a hidden tab, which paints no frame', async () => {
    setVisibility('hidden')
    fire(new MouseEvent('click'))
    expect(await hasSettled(readerInputSettled(currentReaderInput()!))).toBe(true)
  })

  it('settles when the tab is hidden during the wait', async () => {
    fire(new MouseEvent('click'))
    const settled = readerInputSettled(currentReaderInput()!)
    setVisibility('hidden')
    expect(await hasSettled(settled)).toBe(true)
  })
})
