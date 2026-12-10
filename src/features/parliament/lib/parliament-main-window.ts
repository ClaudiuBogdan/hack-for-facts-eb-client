/**
 * The main page's twelve-month window (owner, 10 Dec 2026): its figures count from the same day back a year. The day
 * is today in Bucharest minus twelve months, as `YYYY-MM-DD`. The route's loader computes it ONCE and returns it in
 * its data, so the server's render, its seeded reads and the browser's hydration share one key; nothing computes it
 * from a clock during a render.
 */

const BUCHAREST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Today in Bucharest minus twelve months, `YYYY-MM-DD`; 29 February falls back to the 28th. */
export function parliamentWindowStart(now: Date): string {
  const [year = 0, month = 1, day = 1] = BUCHAREST_DAY.format(now).split('-').map(Number)
  const lastDay = new Date(Date.UTC(year - 1, month, 0)).getUTCDate()
  return `${String(year - 1)}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}
