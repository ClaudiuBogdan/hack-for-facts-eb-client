export interface ClassificationTreeNode {
  readonly code?: string
  readonly description: string
  readonly children?: ClassificationTreeNode[]
}

export type ClassificationTree = ClassificationTreeNode[]
export type ClassificationKind = 'functional' | 'economic'
