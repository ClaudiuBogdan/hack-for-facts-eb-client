import { useCallback, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { MAPS_LIST_PAGE, type MapsHubSearch, type SeriesHubSearch } from '../navigation/maps-search'

export type ListSort = 'updated' | 'name'

/** The hub's keys, the series tab's `scope` included. */
type SearchPatch = Partial<Record<keyof SeriesHubSearch, string | number | undefined>>

/** The hub's own keys as the route read them (`validateMapsHubSearch`). */
export function useHubSearch(): MapsHubSearch {
  return useSearch({ strict: false }) as MapsHubSearch
}

/** Changes some of the address's keys in place, keeping the rest (`lang` included). */
export function usePatchHubSearch(): (patch: SearchPatch) => void {
  const navigate = useNavigate()
  return useCallback(
    (patch: SearchPatch) => void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, ...patch }), replace: true, resetScroll: false }),
    [navigate],
  )
}

const collator = new Intl.Collator('ro', { sensitivity: 'base' })

/** „Șomaj” → „somaj”: a search matches with or without diacritics, in any case. */
function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/**
 * A list's search, sort and length, read from the address (`q`, `sort`, `n`): the filter folds diacritics, the name
 * sort follows the Romanian alphabet (Sate · Șomaj · Zone), the latest change comes first otherwise.
 */
export function useListControls<T extends { readonly title: string; readonly updatedAt: string }>(
  items: readonly T[],
  search: MapsHubSearch,
): { readonly query: string; readonly sort: ListSort; readonly shown: number; readonly matched: readonly T[]; readonly visible: readonly T[] } {
  const query = search.q ?? ''
  const sort: ListSort = search.sort === 'name' ? 'name' : 'updated'
  const shown = search.n ?? MAPS_LIST_PAGE
  const matched = useMemo(() => {
    const folded = foldText(query.trim())
    return items
      .filter((item) => folded === '' || foldText(item.title).includes(folded))
      .sort((first, second) => (sort === 'name' ? collator.compare(first.title, second.title) : second.updatedAt.localeCompare(first.updatedAt)))
  }, [items, query, sort])
  const visible = useMemo(() => matched.slice(0, shown), [matched, shown])
  return { query, sort, shown, matched, visible }
}
