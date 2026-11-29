/**
 * The functional chapter a spending line belongs to, by the rules the entity
 * page's own grouping uses (`useFinancialData`): invisible characters dropped,
 * unclassified codes (`00.00.00`, `0`) skipped, the code's first two digits.
 * A module of its own so server code (the page's markdown) can use it without
 * a React hook module.
 */
export function functionalChapterOf(codeLike: string | null | undefined): string | null {
  // \p{Cf}: the zero-width and BOM characters; trim() also takes the no-break space.
  const code = (codeLike ?? '').replace(/\p{Cf}/gu, '').trim()
  if (!code || code === '00.00.00' || code === '0') return null
  return code.replace(/\.$/, '').match(/^(\d{2})/)?.[1] ?? null
}
