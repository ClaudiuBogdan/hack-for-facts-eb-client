import { REFUSED_FILTERS, type FilterKey, type PopulationId } from './analytics-model'

/**
 * As if the API served `keys` again on every population (fields PROC-002 and PROC-003 refuse now): the machinery behind a
 * refused filter stays tested, and comes back by the one list edit. `serveForTest` returns the restore, for a test that awaits.
 */
export function serveForTest(keys: readonly FilterKey[]): () => void {
  const lists = REFUSED_FILTERS as Record<PopulationId, readonly FilterKey[]>
  const saved = { ...lists }
  for (const tip of Object.keys(lists) as PopulationId[]) lists[tip] = lists[tip].filter((key) => !keys.includes(key))
  return () => {
    Object.assign(lists, saved)
  }
}

export function whileServed<T>(keys: readonly FilterKey[], run: () => T): T {
  const restore = serveForTest(keys)
  try {
    return run()
  } finally {
    restore()
  }
}
