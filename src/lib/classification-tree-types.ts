export interface ClassificationTreeNode {
  readonly code?: string
  readonly description: string
  readonly children?: ClassificationTreeNode[]
}

export type ClassificationTree = ClassificationTreeNode[]
export type ClassificationKind = 'functional' | 'economic'

/** What the lists write where a sum has no code: a name for the absence of one. Its page is not in search. */
export const NO_CODE = '00'
