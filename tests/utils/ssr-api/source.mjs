/**
 * Where the harness answers a read from, given its mode and the read:
 * - `recorded`: recording, so the live answer is taken, redacted and saved (`SSR_API_MODE=record`).
 * - `fixture`: its recorded answer.
 * - `missing`: an error, with no request leaving the machine. This covers every read in strict mode, the national
 *   budget's reads, and a browser's read with no recording. A browser miss already fails its test (the check counts
 *   every unserved browser read), so forwarding it bought nothing and reached the live API first
 *   (client-entity-analytics, TEST-001, 29 November 2026).
 * - `passthrough`: a server render's read with no recording, forwarded to the dev API as the tests did before.
 */
export function sourceOf({ mode, recorded, nationalBudget, from }) {
  if (mode === 'record') return 'recorded'
  if (recorded) return 'fixture'
  if (mode === 'strict' || nationalBudget || from === 'browser') return 'missing'
  return 'passthrough'
}
