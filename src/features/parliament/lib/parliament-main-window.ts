/**
 * The main page's twelve-month window (owner, 10 Dec 2026): its figures count from the same day back a year. The day
 * is today in Bucharest minus twelve months, as `YYYY-MM-DD`. The route's loader computes it ONCE and returns it in
 * its data, so the server's render, its seeded reads and the browser's hydration share one key; nothing computes it
 * from a clock during a render.
 */

const BUCHAREST_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Today in Bucharest minus twelve months, `YYYY-MM-DD`; 29 February falls back to the 28th. */
export function parliamentWindowStart(now: Date): string {
  const parts = BUCHAREST_DAY.formatToParts(now)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value)
  const year = part('year')
  const month = part('month')
  const day = part('day')
  const lastDay = new Date(Date.UTC(year - 1, month, 0)).getUTCDate()
  return `${String(year - 1)}-${String(month).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`
}

/** The window's last day: twelve months after its first, which is never 29 February (see above). */
export function parliamentWindowEnd(windowStart: string): string {
  return `${String(Number(windowStart.slice(0, 4)) + 1)}${windowStart.slice(4)}`
}
