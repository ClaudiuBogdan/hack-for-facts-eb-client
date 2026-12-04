import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { statisticsComparisonsSearchSchema } from '@/schemas/statistics-search'
import { COMPARISON_EXAMPLE_PRESET } from '../lib/comparison-presets'
import type { ComparisonSearchPatch } from '../lib/comparison-search-edits'

// The route's search also carries the site's own settings (lang, currency, inflation_adjusted): only the comparison's
// keys say whether the reader has chosen anything, and only they are cleared on a reset.
const comparisonKeys = (): readonly string[] => Object.keys(statisticsComparisonsSearchSchema.schema().shape)

/** True while the address names nothing of the comparison: the page then shows its worked example. */
export function showsComparisonExample(search: Readonly<Record<string, unknown>>): boolean {
  return comparisonKeys().every((key) => search[key] === undefined)
}

/** The address with the comparison cleared and the site's settings kept. */
export function clearedComparisonSearch(search: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const keys = new Set(comparisonKeys())
  return Object.fromEntries(Object.entries(search).filter(([key]) => !keys.has(key)))
}

/**
 * The comparison's address: what the URL holds, whether the page is showing
 * its worked example in place of an empty one, and the two ways it is
 * written — a patch merged over the current search, or a reset to nothing.
 * The edits themselves are pure (`editComparisonSearch`); this owns the
 * router alone.
 */
export function useComparisonSearch() {
  const search = useSearch({ from: '/ins/comparatii/' })
  const navigate = useNavigate({ from: '/ins/comparatii/' })
  const exampleMode = showsComparisonExample(search)
  const effectiveSearch = exampleMode ? COMPARISON_EXAMPLE_PRESET.search : search

  const apply = useCallback(
    (edited: ComparisonSearchPatch | null) => {
      if (!edited) return
      void navigate({
        search: (previous) => ({ ...previous, ...edited.patch }),
        replace: edited.replace,
      })
    },
    [navigate],
  )
  const reset = useCallback(() => void navigate({ search: clearedComparisonSearch, replace: false }), [navigate])

  return { search, exampleMode, effectiveSearch, apply, reset }
}
