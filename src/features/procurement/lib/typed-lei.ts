/**
 * An amount in lei as a reader types it: „1.000", „1 000", „1000,50", and as an English reader does: „1,000", „1,000.50",
 * „1250.50". Lei have two decimals at most, so one or two digits after the last mark are the bani and three are a group of
 * thousands. Null for anything else (another grouping, one mark for both, more digits than a number holds), never a guess.
 */
export function typedLei(text: string): number | null {
  const parts = /^([1-9]\d{0,2}(?:([., ])\d{3})(?:\2\d{3})*|\d+)(?:([.,])(\d{1,2}))?$/u.exec(text.trim().replace(/\s/gu, ' '))
  if (!parts) return null
  const [, whole = '', group, mark, bani = '0'] = parts
  if (group !== undefined && group === mark) return null
  const value = Number(`${whole.replace(/[., ]/gu, '')}.${bani}`)
  return value <= Number.MAX_SAFE_INTEGER ? value : null
}
