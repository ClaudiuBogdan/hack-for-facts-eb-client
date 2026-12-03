import type { ClassificationTree, ClassificationTreeNode } from '@/lib/classification-tree-types'
import { classificationTree } from '#classification-trees'
import type { ChallengeLocale } from '../../types'

function buildChapterDescriptionMap(source: readonly ClassificationTreeNode[]): Map<string, string> {
  const descriptionMap = new Map<string, string>()
  const stack = [...source]

  while (stack.length > 0) {
    const node = stack.pop()
    if (!node) continue

    if (typeof node.code === 'string' && /^\d{2}$/.test(node.code)) {
      descriptionMap.set(node.code, node.description)
    }

    if (Array.isArray(node.children)) {
      stack.push(...node.children)
    }
  }

  return descriptionMap
}

const chapterMaps = new WeakMap<ClassificationTree, Map<string, string>>()

export function chapterDescriptions(kind: 'functional' | 'economic', locale: ChallengeLocale) {
  const tree = classificationTree(kind, locale)
  let map = chapterMaps.get(tree)
  if (!map) {
    map = buildChapterDescriptionMap(tree)
    chapterMaps.set(tree, map)
  }
  return map
}
