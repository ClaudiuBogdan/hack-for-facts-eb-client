/**
 * A text as the classifications' search compares it: lower case, without diacritics (the old cedilla letters too). It
 * keeps the length of the text, so a match's place in it is its place in the text as written.
 */
export function foldForSearch(text: string): string {
  return Array.from(text, (letter) => (letter.length === 1 ? letter.normalize('NFD').charAt(0) : letter))
    .join('')
    .toLowerCase()
}
