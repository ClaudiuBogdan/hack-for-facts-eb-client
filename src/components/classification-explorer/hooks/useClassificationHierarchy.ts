import { useMemo } from 'react'
import type { ClassificationHierarchy, ClassificationNode } from '@/types/classification-explorer'
import { classificationHierarchy } from '@/lib/classification-explorer-utils'

/**
 * Hook to get hierarchy information for a specific classification code
 * Returns the node, its parents, children, and siblings
 */
export function useClassificationHierarchy(
  tree: readonly ClassificationNode[],
  code: string | undefined
): ClassificationHierarchy | null {
  return useMemo(() => (code ? classificationHierarchy({ tree, code }) : null), [tree, code])
}
