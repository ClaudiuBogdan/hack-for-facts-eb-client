import type { ExecutionLineItem } from '@/lib/api/entities'
import { functionalChapterOf } from '@/lib/functional-chapter'
import type { ChallengeEntityAnalysisTreemapDepth } from '../../schemas/challenge-entity-analysis-route-search-schema'

export function groupCodeAtDepth(raw: string | null | undefined, depth: Exclude<ChallengeEntityAnalysisTreemapDepth, 'chapter'>) {
  return (raw ?? '').replace(/[^0-9.]/g, '').split('.').filter(Boolean)
    .slice(0, depth === 'subchapter' ? 2 : 3).join('.')
}

type GroupingRow = Pick<ExecutionLineItem, 'account_category' | 'functionalClassification' | 'economicClassification'>

export function countBudgetGroups(rows: readonly GroupingRow[], primary: 'fn' | 'ec', depth: ChallengeEntityAnalysisTreemapDepth) {
  const keys = new Set<string>()
  for (const row of rows) {
    // At chapter depth the economic accordion groups expenditures only.
    if (depth === 'chapter' && primary === 'ec' && row.account_category !== 'ch') continue
    const raw = primary === 'fn' ? row.functionalClassification?.functional_code : row.economicClassification?.economic_code
    const code = depth === 'chapter' ? functionalChapterOf(raw) : groupCodeAtDepth(raw, depth)
    if (code) keys.add(code)
  }
  return keys.size
}
