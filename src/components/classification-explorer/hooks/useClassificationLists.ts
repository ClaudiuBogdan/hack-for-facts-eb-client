import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type {
  ClassificationType,
  FlatClassification,
} from '@/types/classification-explorer'
import {
  getAllClassifications,
  buildClassificationTree,
  mergeClassifications,
} from '@/lib/classification-explorer-utils'
import { getUserLocale } from '@/lib/utils'
import { getAllFunctionalClassifications, getAllEconomicClassifications } from '@/lib/api/labels'

/**
 * The site's own list. A browser loads it when it is first asked for, and the lookup then suspends: here the wait is a
 * state of the page, so that what the server drew stays on the screen meanwhile.
 */
async function loadStaticList(type: ClassificationType): Promise<readonly FlatClassification[]> {
  try {
    return getAllClassifications(type)
  } catch (thrown) {
    if (!(thrown instanceof Promise)) throw thrown
    await thrown
    return getAllClassifications(type)
  }
}

/**
 * The explorer's data: the site's own list, and the codes only the API holds (a name of the site's own wins), flat and as
 * a tree. The same merge as `useClassificationData`, without its suspension.
 */
export function useClassificationLists(type: ClassificationType) {
  // Fetch classifications from API
  const { data: apiClassifications, isLoading: isApiLoading } = useQuery({
    queryKey: ['native-classifications', type],
    queryFn: ({ signal }) => type === 'functional' ? getAllFunctionalClassifications(signal) : getAllEconomicClassifications(signal),
    staleTime: 1000 * 60 * 60, // 1 hour
    gcTime: 1000 * 60 * 60 * 24, // 24 hours
  })

  // Get static classifications
  const { data: staticClassifications, error } = useQuery({
    queryKey: ['static-classifications', getUserLocale(), type],
    queryFn: () => loadStaticList(type),
    staleTime: Number.POSITIVE_INFINITY,
  })

  // Merge API and static classifications
  const flatClassifications = useMemo(
    () => mergeClassifications(staticClassifications ?? [], apiClassifications ?? []),
    [staticClassifications, apiClassifications]
  )

  // Build tree structure
  const treeData = useMemo(
    () => buildClassificationTree(flatClassifications),
    [flatClassifications]
  )

  return {
    flatClassifications,
    treeData,
    /** Nothing can be drawn yet: a list is still on its way. */
    isLoading: (!staticClassifications && !error) || isApiLoading,
    /** Both lists were read: the data hold every code the page can show. */
    isComplete: staticClassifications !== undefined && apiClassifications !== undefined,
    /** The site's own list could not be loaded. */
    error,
  }
}
