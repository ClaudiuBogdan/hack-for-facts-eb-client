import type { SupportedLocale } from './i18n'
import type { ClassificationKind, ClassificationTree } from './classification-tree-types'

type Lists = Readonly<Record<ClassificationKind, ClassificationTree>>
type LanguageRead =
  | { readonly state: 'loading'; readonly promise: Promise<void> }
  | { readonly state: 'ready'; readonly lists: Lists }
  | { readonly state: 'failed'; readonly error: unknown }

const reads = new Map<SupportedLocale, LanguageRead>()
const urls = import.meta.glob<string>('../assets/*-classifications-general-*.json', {
  eager: true, import: 'default', query: '?url&no-inline',
})

async function readList(kind: ClassificationKind, locale: SupportedLocale): Promise<ClassificationTree> {
  const response = await fetch(urls[`../assets/${kind}-classifications-general-${locale}.json`])
  if (!response.ok) throw new Error(`Could not load ${kind} classifications for ${locale} (HTTP ${response.status})`)
  return response.json()
}

/** The first render needing names suspends on the language's immutable JSON assets.
 * Grouping, drilldown and export then share the same synchronous lookups. */
export function classificationTree(kind: ClassificationKind, locale: SupportedLocale): ClassificationTree {
  const read = reads.get(locale)
  if (read?.state === 'ready') return read.lists[kind]
  if (read?.state === 'failed') throw read.error
  if (read?.state === 'loading') throw read.promise

  const promise = Promise.all([readList('functional', locale), readList('economic', locale)]).then(
    ([functional, economic]) => { reads.set(locale, { state: 'ready', lists: { functional, economic } }) },
    (error: unknown) => { reads.set(locale, { state: 'failed', error }) },
  )
  reads.set(locale, { state: 'loading', promise })
  throw promise
}
