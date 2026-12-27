// Where a set's figures begin to be comparable. INS says it in the set's notes, in prose, and nowhere else.

/** Years that are no year of the series: of a law, of a version of a standard; and „the data are there since". */
const LAWS = /\b(legea|legii|hotararea|hg|ordonanta|oug|og|ordinul|regulament\w*|directiva|decizia|decretul|rev\.?|sec)\b[^.;,]{0,45}?(19|20)\d\d(\/\d+)?/gu
const SINCE = /(disponibile|disponibila|furnizat date|serii de date|date in aceasta structura)[^.;]{0,30}?incepand (cu|din)[^.;]{0,20}?(19|20)\d\d/gu
/** A revision of the figures of a year changes no definition. */
const REVISED = /(aferente|pentru) (anului|anul|anilor|anii)[^.;]{0,30}(19|20)\d\d[^.;]{0,40}(modificat|revizuit|provizori|definitiv|semidefinitiv)\w*/gu

const YEAR = '((?:19|20)\\d\\d)'
/** A new rule from a year on, or one that ends with it: the figures are comparable from the year after. */
const FROM = new RegExp(`(?:incepand|incepind)(?: cu| din| de la)?((?: [a-z.]+){0,4}?) ${YEAR}`, 'gu')
const UNTIL = new RegExp(`\\bp[ai]na (?:in|la)(?: [a-z.]+){0,4}? ${YEAR}`, 'gu')
const SPAN = new RegExp(`${YEAR} ?[-–] ?${YEAR}`, 'gu')
/** A rule that begins within a year: that year is no whole one of either. */
const WITHIN = /(trimestrul (ii|iii|iv)|semestrul ii|luna|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie)\b/u

const plain = (text: string) => text.replace(/<[^>]*>/gu, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/gu, ' ')

/**
 * The first year from which the figures up to `last` are of one kind: the latest year in which INS's notes begin a new rule, or the one
 * after a rule ends. A year named for another reason only makes the drawing shorter. `null` where the notes say that the figures cannot
 * be compared and name no year.
 */
export function comparableFrom(notes: readonly (string | null | undefined)[], last: number): number | null {
  const text = plain(notes.filter(Boolean).join(' . ')).replace(LAWS, ' ').replace(SINCE, ' ').replace(REVISED, ' ')
  const years = [
    ...[...text.matchAll(FROM)].map((match) => Number(match[2]) + (WITHIN.test(match[1]!) ? 1 : 0)),
    ...[...text.matchAll(UNTIL)].map((match) => Number(match[1]) + 1),
    ...[...text.matchAll(SPAN)].map((match) => Number(match[2]) + 1),
  ].filter((year) => year <= last)
  if (years.length === 0) return /(nu sunt|nu este|nu pot fi) comparabil/u.test(text) ? null : 0
  return Math.max(...years)
}
