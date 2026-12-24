/**
 * Types for Classification Explorer
 */

/**
 * Type of classification system
 */
export type ClassificationType = 'functional' | 'economic'

/**
 * Level within the classification hierarchy
 * - chapter: Top level (e.g., "68" or "10")
 * - subchapter: Second level (e.g., "68.03" or "10.01")
 * - paragraph: Third level (e.g., "68.03.01" or "10.01.01")
 */
export type ClassificationLevel = 'chapter' | 'subchapter' | 'paragraph'

/**
 * A single classification node with hierarchy information
 */
export type ClassificationNode = {
  readonly code: string
  readonly name: string
  readonly description?: string
  readonly level: ClassificationLevel
  readonly parent?: string
  readonly children: readonly ClassificationNode[]
  readonly hasChildren: boolean
}

/** What a page writes about a code: the code, its name and, for a sub-code, the code above it. */
export type ClassificationEntry = Pick<ClassificationNode, 'code' | 'name' | 'parent'>

/**
 * Complete hierarchy information for a classification node
 */
export type ClassificationHierarchy = {
  readonly node: ClassificationEntry
  readonly parents: readonly ClassificationEntry[]
  readonly children: readonly ClassificationEntry[]
  readonly siblings: readonly ClassificationEntry[]
  /** False while the API's list was not read: codes only it holds may be missing. */
  readonly isWhole?: boolean
}

/**
 * Flattened classification entry (from existing data structure)
 */
export type FlatClassification = {
  readonly code: string
  readonly name: string
  readonly description?: string
  /** The code the list files this one under; a code without it is placed by its number. */
  readonly parent?: string
}

/**
 * Tree expansion state
 */
export type TreeExpansionState = {
  readonly expandedNodes: Set<string>
  readonly toggleNode: (code: string) => void
  readonly expandNode: (code: string) => void
  readonly collapseNode: (code: string) => void
  readonly expandPath: (codes: readonly string[]) => void
  readonly collapseAll: () => void
}

/**
 * Search state and actions
 */
export type ClassificationSearchState = {
  readonly searchTerm: string
  readonly debouncedSearchTerm: string
  readonly setSearchTerm: (term: string) => void
  readonly clearSearch: () => void
  readonly isSearching: boolean
}
