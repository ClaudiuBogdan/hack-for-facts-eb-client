import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LANDING_SEARCH_SHORTCUT_SCRIPT } from './search-shortcut-script'

/**
 * The landing head's ⌘K, run as the browser runs it: the script text, in a
 * document whose page code has not arrived yet.
 */

const run = () => new Function(LANDING_SEARCH_SHORTCUT_SCRIPT)()
const pressCtrlK = (target: EventTarget = document.body, init: KeyboardEventInit = {}) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', ctrlKey: true, bubbles: true, cancelable: true, ...init }))

let input: HTMLInputElement
let focuses = 0
const countFocus = () => {
  focuses += 1
}

beforeAll(() => {
  run()
  // A second run, as a client navigation back to the landing makes: still one listener.
  run()
})

beforeEach(() => {
  window.history.replaceState({}, '', '/')
  document.body.innerHTML = '<input role="combobox" aria-label="Caută" /><input aria-label="Alt câmp" />'
  input = document.querySelector<HTMLInputElement>('input[role="combobox"]')!
  focuses = 0
  input.addEventListener('focus', countFocus)
})

afterEach(() => {
  delete (window as { __searchShortcutClaims?: number }).__searchShortcutClaims
  document.body.innerHTML = ''
})

describe('the landing head’s ⌘K, before the page’s code', () => {
  it('focuses the search field once and keeps the browser’s own shortcut out', () => {
    expect(pressCtrlK()).toBe(false)
    expect(input).toHaveFocus()
    expect(focuses).toBe(1)
  })

  it('leaves ⌘K in the search field itself to the browser, as the page’s own handlers do', () => {
    input.focus()
    focuses = 0
    expect(pressCtrlK(input)).toBe(true)
    expect(input).toHaveFocus()
    expect(focuses).toBe(0)
  })

  it('leaves ⌘K alone in another field, as the page’s own handlers do', () => {
    const other = document.querySelector<HTMLInputElement>('input[aria-label="Alt câmp"]')!
    other.focus()
    expect(pressCtrlK(other)).toBe(true)
    expect(other).toHaveFocus()
  })

  it('stands down once the page’s own handler has claimed ⌘K', () => {
    ;(window as { __searchShortcutClaims?: number }).__searchShortcutClaims = 1
    expect(pressCtrlK()).toBe(true)
    expect(input).not.toHaveFocus()
  })

  it('stands down for good once the page’s code has taken over, even with no claim left', () => {
    ;(window as { __searchShortcutClaims?: number }).__searchShortcutClaims = 0
    expect(pressCtrlK()).toBe(true)
    expect(input).not.toHaveFocus()
  })

  it('tells the search field a composition is open, which it cannot see begin before hydration', () => {
    // Also once the page's code has taken ⌘K over: the field reads it as it hydrates.
    ;(window as { __searchShortcutClaims?: number }).__searchShortcutClaims = 0
    input.focus()
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    expect((window as { __searchComposing?: number }).__searchComposing).toBe(1)
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    expect((window as { __searchComposing?: number }).__searchComposing).toBe(0)
  })

  it('does nothing on another page the reader went on to', () => {
    window.history.replaceState({}, '', '/companies')
    expect(pressCtrlK()).toBe(true)
    expect(input).not.toHaveFocus()
  })

  it('leaves a composition, other modifiers and other keys alone', () => {
    expect(pressCtrlK(document.body, { isComposing: true })).toBe(true)
    expect(pressCtrlK(document.body, { shiftKey: true })).toBe(true)
    expect(pressCtrlK(document.body, { altKey: true })).toBe(true)
    expect(pressCtrlK(document.body, { ctrlKey: false })).toBe(true)
    expect(pressCtrlK(document.body, { code: 'KeyJ', key: 'j' })).toBe(true)
    expect(input).not.toHaveFocus()
  })
})
