import { classificationTree } from '#classification-trees'
import type { ClassificationKind, ClassificationTreeNode } from './classification-tree-types'
import type { SeoLocale } from './page-head'

/** What a classification code's head names: the code, its name and, for a sub-code, its chapter's. */
export type ClassificationPageFacts = {
  readonly kind: ClassificationKind
  readonly code: string
  readonly name: string
  readonly chapter: string | null
  /** The other language's list holds the code too: only then is its page offered in both languages. */
  readonly inBothLanguages: boolean
}

/** `70.00` and `70` are one code, as the page reads them. */
export function normalizeClassificationCode(code: string): string {
  return code.trim().replace(/(\.00)+$/u, '')
}

function nameOf(nodes: readonly ClassificationTreeNode[] | undefined, code: string): string | null {
  for (const node of nodes ?? []) {
    if (node.code === code) return node.description.trim()
    const found = nameOf(node.children, code)
    if (found) return found
  }
  return null
}

/**
 * A code's facts from the static lists, in the response's language; null for a code they do not hold (the page may
 * still draw one the API adds: it is then served, unindexed). Read on the server only: the lists stay out of the
 * browser's eager code (GSC-001 A1).
 */
export function classificationPageFacts(kind: ClassificationKind, rawCode: string, locale: SeoLocale): ClassificationPageFacts | null {
  const code = normalizeClassificationCode(rawCode)
  if (code === '') return null
  const tree = classificationTree(kind, locale)
  const name = nameOf(tree, code)
  if (!name) return null
  const parent = code.includes('.') ? code.split('.')[0]! : null
  const chapter = parent ? nameOf(tree, parent) : null
  const inBothLanguages = nameOf(classificationTree(kind, locale === 'en' ? 'ro' : 'en'), code) !== null
  return { kind, code, name, chapter, inBothLanguages }
}
