import type { ReplaceableFilterKey } from '@/lib/chart-filter-utils'

/**
 * What a bulk filter replace sends to analytics: the field and how many occurrences, never the values replaced. They can be
 * budget-entity codes (TEL-001, owner 11 December 2026).
 */
export function bulkReplaceEventProperties(field: ReplaceableFilterKey, occurrences: number) {
  return { action: 'bulk_filter_replace', field, occurrences } as const
}
