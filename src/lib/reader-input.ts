/**
 * Which input from the reader the page is answering right now: a press, a
 * click or a key, from the moment the browser dispatches it until the task
 * after it. Work started inside that window is charged to the interaction
 * (Interaction to Next Paint), so the router can let the browser paint first
 * (`src/lib/reader-navigation.ts`) and the route warm-up can stand aside
 * (`src/hooks/use-warm-route-code.ts`). Only trusted events count: a script's
 * own `click()` or `navigate()` is no reader waiting.
 */

export type ReaderInput =
  { readonly type: 'pointerdown' | 'pointerup' | 'click' } | { readonly type: 'keydown'; readonly key: string; readonly code: string; readonly repeat: boolean }

/** A key held down longer than this is not waited for: its release is no longer part of the press. */
const KEY_HOLD_MAX_MS = 500
const POINTER_STARTS = ['pointerdown', 'pointerup', 'click'] as const
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'])
const ACTIVATION_KEYS = new Set(['Enter', ' '])
const TEXT_FIELD = 'textarea, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=range], [type=color], [type=file], [type=image])'

/**
 * A key typed into a text field: it edits the text, and a field the address
 * keeps (`?q=`) would show the keystroke only once its navigation commits.
 * Only Enter there may follow a link (a search result).
 */
function typesText(event: KeyboardEvent): boolean {
  const { target } = event
  if (!(target instanceof HTMLElement) || event.key === 'Enter') return false
  return target.isContentEditable || target.matches(TEXT_FIELD)
}

let current: ReaderInput | null = null
/** Keys down now, by `code`, with whoever waits for their release. */
const held = new Map<string, Set<() => void>>()

function keyCameUp(code: string): void {
  const waiters = held.get(code)
  held.delete(code)
  waiters?.forEach((resolve) => resolve())
}

type TrackOptions = {
  readonly target?: Window
  /** Whether the browser dispatched it for the reader; tests stand in for `isTrusted`. */
  readonly isTrusted?: (event: Event) => boolean
}

/** Listens app-wide, ahead of every handler (capture, on the window); returns the way to stop. */
export function trackReaderInput({ target = window, isTrusted = (event) => event.isTrusted }: TrackOptions = {}): () => void {
  const begin = (input: ReaderInput) => {
    // The first input of the task is the one answered: Enter's keydown, not the click it sets off.
    if (current) return
    current = input
    setTimeout(() => {
      current = null
    }, 0)
  }
  const onPointer = (event: Event) => {
    if (isTrusted(event)) begin({ type: event.type as 'pointerdown' | 'pointerup' | 'click' })
  }
  const onKeyDown = (event: KeyboardEvent) => {
    // A modifier alone does nothing; Enter while an input method composes commits its text.
    if (!isTrusted(event) || MODIFIER_KEYS.has(event.key) || event.isComposing || typesText(event)) return
    if (!held.has(event.code)) held.set(event.code, new Set())
    begin({ type: 'keydown', key: event.key, code: event.code, repeat: event.repeat })
  }
  const onKeyUp = (event: KeyboardEvent) => {
    if (isTrusted(event)) keyCameUp(event.code)
  }
  // A key released while the window had lost the focus sends no keyup. Only the window's own blur: an element's,
  // which capture also sees, is the focus moving inside the page (Enter on a search result moves it to the link).
  const onBlur = (event: Event) => {
    if (!(event.target instanceof Node)) [...held.keys()].forEach(keyCameUp)
  }

  const options = { capture: true, passive: true }
  for (const type of POINTER_STARTS) target.addEventListener(type, onPointer, options)
  target.addEventListener('keydown', onKeyDown, options)
  target.addEventListener('keyup', onKeyUp, options)
  target.addEventListener('blur', onBlur, options)
  return () => {
    for (const type of POINTER_STARTS) target.removeEventListener(type, onPointer, options)
    target.removeEventListener('keydown', onKeyDown, options)
    target.removeEventListener('keyup', onKeyUp, options)
    target.removeEventListener('blur', onBlur, options)
    current = null
    held.clear()
  }
}

/** The reader's input being answered in this task, or null. */
export function currentReaderInput(): ReaderInput | null {
  return current
}

/** A press, a click, Enter or Space: the input follows a link or presses a button. Tab and the arrows only move. */
export function isActivation(input: ReaderInput | null): boolean {
  if (!input) return false
  return input.type !== 'keydown' || ACTIVATION_KEYS.has(input.key)
}

/**
 * Until Enter or Space comes up, whose release belongs to the same interaction: at most half a second, and not for a
 * key repeating while held. Other keys (an arrow on tabs kept in the address) show their change at the press.
 */
function keyReleased(input: ReaderInput): Promise<void> {
  if (input.type !== 'keydown' || input.repeat || !ACTIVATION_KEYS.has(input.key)) return Promise.resolve()
  const waiters = held.get(input.code)
  if (!waiters) return Promise.resolve()
  return new Promise((resolve) => {
    waiters.add(resolve)
    setTimeout(resolve, KEY_HOLD_MAX_MS)
  })
}

/**
 * Resolves once the reader has seen the answer to their input: its key has
 * come up, and the browser has painted a frame. At once in a hidden tab,
 * which paints none.
 */
export function readerInputSettled(input: ReaderInput): Promise<void> {
  return new Promise((resolve) => {
    if (document.visibilityState === 'hidden') {
      resolve()
      return
    }
    const done = () => {
      document.removeEventListener('visibilitychange', onHidden)
      resolve()
    }
    const onHidden = () => {
      if (document.visibilityState === 'hidden') done()
    }
    document.addEventListener('visibilitychange', onHidden)
    void keyReleased(input).then(() => requestAnimationFrame(() => setTimeout(done, 0)))
  })
}
