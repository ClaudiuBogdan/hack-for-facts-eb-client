/**
 * Runs `change` once the focus has landed where it was going. Closing a
 * list or swapping a field for its chip during the blur removes nodes while
 * the focus is on `body`; Radix's focus scope then takes it to the sheet,
 * and the tap or Tab that caused the blur goes nowhere (the field tapped
 * gets no focus, a phone no keyboard).
 */
export function afterFocusMoves(change: () => void) {
  window.setTimeout(change, 0)
}
