import type { SupportedLocale } from './i18n'
import type { ClassificationKind, ClassificationTree } from './classification-tree-types'

type Lists = Readonly<Record<ClassificationKind, ClassificationTree>>
type LanguageRead =
  | { readonly state: 'loading'; readonly promise: Promise<void> }
  | { readonly state: 'ready'; readonly lists: Lists }
  | { readonly state: 'failed'; readonly error: unknown }
type LoadList = (kind: ClassificationKind, locale: SupportedLocale) => Promise<ClassificationTree>

// One chunk per list, loaded when a page first needs its language's names. As modules, the dev server and the build
// serve them alike (a fetch of the JSON's own URL meets the app's routes in dev and answers 404).
const lists = import.meta.glob<ClassificationTree>('../assets/*-classifications-general-*.json', { import: 'default' })

function loadList(kind: ClassificationKind, locale: SupportedLocale): Promise<ClassificationTree> {
  const load = lists[`../assets/${kind}-classifications-general-${locale}.json`]
  return load ? load() : Promise.reject(new Error(`No ${kind} classifications for ${locale}`))
}

/**
 * The first render needing names suspends on the language's lists; grouping, drilldown and export then share the same
 * synchronous lookups. A failed read is thrown again, for the section's error boundary.
 */
export function createClassificationTrees(load: LoadList = loadList) {
  const reads = new Map<SupportedLocale, LanguageRead>()
  return function classificationTree(kind: ClassificationKind, locale: SupportedLocale): ClassificationTree {
    const read = reads.get(locale)
    if (read?.state === 'ready') return read.lists[kind]
    if (read?.state === 'failed') throw read.error
    if (read?.state === 'loading') throw read.promise

    const promise = Promise.all([load('functional', locale), load('economic', locale)]).then(
      ([functional, economic]) => {
        reads.set(locale, { state: 'ready', lists: { functional, economic } })
      },
      (error: unknown) => {
        reads.set(locale, { state: 'failed', error })
      },
    )
    reads.set(locale, { state: 'loading', promise })
    throw promise
  }
}

export const classificationTree = createClassificationTrees()
