import { foldText } from './text-fold'

/** `PL-x 406/2024`, `PL 406 / 2024` and `plx406/2024` are one reference; so are `L337/2024` and `L 337/2024`. */
function foldReference(value: string): string {
  return foldText(value)
    .replace(/[\s.-]+/gu, '')
    .replace(/^plx/u, 'pl')
}

/**
 * Whether what a reader typed names one of the bill's registration numbers. With the letters it is that register's
 * number (`L337` is not `PL-x 337`); bare digits match either.
 */
export function matchesBillReference(references: readonly string[], typed: string): boolean {
  const needle = foldReference(typed)
  if (needle === '') return false
  return references.some((reference) => {
    const folded = foldReference(reference)
    return /^\p{L}/u.test(needle) ? folded.startsWith(needle) : folded.replace(/^\p{L}+/u, '').includes(needle)
  })
}
