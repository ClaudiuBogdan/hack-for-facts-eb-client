import functionalRo from '@/assets/functional-classifications-general-ro.json'
import functionalEn from '@/assets/functional-classifications-general-en.json'
import economicRo from '@/assets/economic-classifications-general-ro.json'
import economicEn from '@/assets/economic-classifications-general-en.json'
import type { SupportedLocale } from './i18n'
import type { ClassificationKind, ClassificationTree } from './classification-tree-types'

// The server serves either language concurrently. The caller chooses its
// request's tree; these immutable inputs never enter a browser bundle.
const trees = {
  ro: { functional: functionalRo, economic: economicRo },
  en: { functional: functionalEn, economic: economicEn },
}

export function classificationTree(kind: ClassificationKind, locale: SupportedLocale): ClassificationTree {
  return trees[locale][kind]
}
