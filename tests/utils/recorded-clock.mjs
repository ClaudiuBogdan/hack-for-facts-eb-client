/**
 * Moves `Date` back to a day, by whole days: the time of day stays, so the browser and the app's server agree however
 * long either has run. Timers stay real. Used for the browser (`api-guard.ts`) and the server (`recorded-clock-server.mjs`).
 * The browser gets this function's text alone, so it holds nothing from outside.
 */
export function moveClockTo(day) {
  const Real = Date
  const wholeDay = 24 * 60 * 60 * 1000
  const offset = Math.floor((Real.now() - Real.parse(day)) / wholeDay) * wholeDay
  globalThis.Date = class Date extends Real {
    constructor(...args) {
      if (args.length === 0) super(Real.now() - offset)
      else super(...args)
    }
    static now() {
      return Real.now() - offset
    }
  }
}
