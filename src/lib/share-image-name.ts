/** The scripts the cards' font has letters of. */
const LETTER = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u

/** A name without the marks nobody sees, which the font would draw as empty boxes, and with single spaces. */
export const visibleName = (name: string): string => name.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/gu, ' ').trim()

/**
 * Whether a share picture may show a name: one written out in full, with at least one letter to draw, and not the code in its place.
 * Shared by the card and the head that names it: the picture's alternative text never says a name the picture does not.
 */
export function isCardName(name: string | null | undefined, code: string | null): name is string {
  const text = visibleName(name ?? '')
  return LETTER.test(text) && !text.includes('*') && text !== code
}
