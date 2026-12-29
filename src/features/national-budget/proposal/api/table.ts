import type { ProposalSearch } from '../../proposal-search'
import { change, flips, type Base, type BudgetLine } from './proposal'

// Keep the sign when showing both directions. Among cuts the largest cut
// comes first. A zero baseline has no rate and always sorts last.
export function tableRows(
  lines: readonly BudgetLine[],
  base: Base,
  { sens, ordine }: Pick<ProposalSearch, 'sens' | 'ordine'>,
  name: (line: BudgetLine) => string,
  locale: string,
) {
  const withChange = lines.map((line) => ({ line, ...change(line.valuesRon, base) }))
  const rows = withChange.filter(({ line, delta }) => {
    if (sens === 'crestere') return delta > 0
    if (sens === 'scadere') return delta < 0
    if (sens === 'schimbat') return flips(line)
    return true
  })
  const direction = sens === 'scadere' ? 1 : -1
  if (ordine === 'nume') {
    const collator = new Intl.Collator(locale, { sensitivity: 'base' })
    rows.sort((a, b) => collator.compare(name(a.line), name(b.line)))
  } else if (ordine === 'diferenta') {
    rows.sort((a, b) => direction * (a.delta - b.delta))
  } else if (ordine === 'procent') {
    rows.sort((a, b) => {
      if (a.percent === null) return b.percent === null ? 0 : 1
      if (b.percent === null) return -1
      return direction * (a.percent - b.percent)
    })
  }
  return {
    visible: rows.map((row) => row.line),
    increaseCount: withChange.filter((row) => row.delta > 0).length,
    decreaseCount: withChange.filter((row) => row.delta < 0).length,
    selected: rows.reduce((sum, { line }) => sum + line.valuesRon.draft27, 0),
    difference: rows.reduce((sum, { delta }) => sum + delta, 0),
  }
}
