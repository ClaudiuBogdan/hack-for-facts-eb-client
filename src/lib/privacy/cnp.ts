/**
 * A Romanian personal numeric code (CNP), recognised as the API recognises it: the client's copy of the server's rule
 * (`src/common/privacy/cnp.ts`, CNP_MASK_VERSION 1, owner decision of 30 Nov 2026). The owner chose it on 1 Dec 2026 for
 * what the client keeps out of caches, agent links and telemetry: a valid CNP, not every long number.
 *
 * A CNP is a run of exactly 13 digits that touches no other digit and passes the checks: the first digit (sex and
 * century) 1–9, the month 01–12, the day 01–31 and the checksum (weights 279146358279, mod 11, 10 → 1). No county
 * check, as on the server. In text taken from an address, a percent escape (`%20`) is a boundary, not digits: a CNP
 * typed after a space is still found.
 *
 * Pure: no I/O, no throws.
 */

const CNP_LENGTH = 13
const WEIGHTS = [2, 7, 9, 1, 4, 6, 3, 5, 8, 2, 7, 9] as const

const isDigit = (char: string | undefined): boolean => char !== undefined && char >= '0' && char <= '9'
const isHex = (char: string | undefined): boolean => char !== undefined && /^[0-9a-f]$/iu.test(char)
const digitAt = (run: string, index: number): number => run.charCodeAt(index) - 48

/** Whether `run` is a valid CNP: 13 digits, first 1–9, month 01–12, day 01–31, the checksum. */
export function isValidCnp(run: string): boolean {
  if (!/^\d{13}$/u.test(run) || run[0] === '0') return false
  const month = digitAt(run, 3) * 10 + digitAt(run, 4)
  const day = digitAt(run, 5) * 10 + digitAt(run, 6)
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const sum = WEIGHTS.reduce((total, weight, index) => total + digitAt(run, index) * weight, 0)
  const rest = sum % 11
  return (rest === 10 ? 1 : rest) === digitAt(run, 12)
}

/** The [start, end) of each valid CNP among the digit runs of `text`, a percent escape counting as a boundary. */
function validCnpSpans(text: string): ReadonlyArray<readonly [number, number]> {
  const spans: Array<readonly [number, number]> = []
  let index = 0
  while (index < text.length) {
    if (text[index] === '%' && isHex(text[index + 1]) && isHex(text[index + 2])) {
      index += 3
      continue
    }
    if (!isDigit(text[index])) {
      index += 1
      continue
    }
    let end = index
    while (isDigit(text[end])) end += 1
    if (end - index === CNP_LENGTH && isValidCnp(text.slice(index, end))) spans.push([index, end])
    index = end
  }
  return spans
}

/** Whether `text` holds a valid CNP. */
export function holdsValidCnp(text: string): boolean {
  return validCnpSpans(text).length > 0
}

/** `text` with each valid CNP replaced by `mask`. */
export function maskValidCnps(text: string, mask: string): string {
  const spans = validCnpSpans(text)
  if (spans.length === 0) return text
  let out = ''
  let from = 0
  for (const [start, end] of spans) {
    out += `${text.slice(from, start)}${mask}`
    from = end
  }
  return `${out}${text.slice(from)}`
}
