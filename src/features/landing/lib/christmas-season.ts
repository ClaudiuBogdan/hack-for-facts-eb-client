/**
 * When the landing wears its Christmas header. It takes itself down: nobody has
 * to ship a release on the seventh of January.
 *
 * Asked by the route's loader and not by the component, so the page the server
 * sent and the page the browser takes over agree even when the season ends
 * between the two.
 */
const FROM = Date.parse('2026-12-01T00:00:00+02:00')
const UNTIL = Date.parse('2027-01-07T00:00:00+02:00')

export function isChristmas(now: Date): boolean {
  const at = now.getTime()
  return at >= FROM && at < UNTIL
}
