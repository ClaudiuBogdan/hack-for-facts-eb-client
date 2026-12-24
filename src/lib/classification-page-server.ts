import { createIsomorphicFn } from '@tanstack/react-start'
import { getAllEconomicClassifications, getAllFunctionalClassifications } from '@/lib/api/labels'
import type { ClassificationEntry, ClassificationNode, ClassificationType, FlatClassification } from '@/types/classification-explorer'
import { buildClassificationTree, classificationHierarchy, getAllClassifications, mergeClassifications } from './classification-explorer-utils'
import { normalizeClassificationCode } from './classification-page-facts'
import type { ServedClassificationChapters, ServedClassificationCode } from './classification-served'
import type { SeoLocale } from './page-head'
import { createKeptSideRead } from './ssr/kept-side-read'

/**
 * What the server's render of a classification page draws: the same names and codes as the page itself, which adds
 * the API's codes to the site's own list (`mergeClassifications`). Read on the server only.
 */

type ApiList = readonly Pick<FlatClassification, 'code' | 'name'>[]

export type ClassificationCodePage =
  | { readonly status: 'found'; readonly hierarchy: ServedClassificationCode; readonly description: string | null | undefined }
  /** Neither list holds the code. */
  | { readonly status: 'missing' }
  /** The site's own list does not hold the code and the API's was not read: the browser asks again. */
  | { readonly status: 'unknown' }

const READ_API_LIST: Readonly<Record<ClassificationType, (signal?: AbortSignal) => Promise<ApiList>>> = {
  functional: getAllFunctionalClassifications,
  economic: getAllEconomicClassifications,
}

const HOUR = 60 * 60_000
// The API's lists change with the budget's nomenclature: an hour is short for them. After a day without an answer the
// list is not known any more, so that no code is called missing by an old one.
const readApiList = createKeptSideRead<ApiList>({ keepMs: HOUR, maxAgeMs: 24 * HOUR, isWhole: (list) => list.length > 0 })

// One tree per list and language, built again only when the API's list was read again.
const trees = new Map<string, { readonly apiList: ApiList | undefined; readonly tree: readonly ClassificationNode[] }>()

async function readTree(type: ClassificationType, locale: SeoLocale) {
  const apiList = await readApiList(type, READ_API_LIST[type])
  const key = `${type}:${locale}`
  const known = trees.get(key)
  if (known && known.apiList === apiList) return known
  const read = { apiList, tree: buildClassificationTree(mergeClassifications(getAllClassifications(type, locale), apiList ?? [])) }
  trees.set(key, read)
  return read
}

const entry = ({ code, name }: ClassificationEntry): ClassificationEntry => ({ code, name })

/**
 * The page's own text on a code, from the site's public files (`.output/public` of a built server, `public` of a
 * checkout). Null for a code without one, said only where the texts are there to look through: `undefined` leaves the
 * question to the browser, which asks for the file.
 */
const readDescription = createIsomorphicFn()
  .client(async (_type: ClassificationType, _code: string, _locale: SeoLocale): Promise<string | null | undefined> => undefined)
  .server(async (type: ClassificationType, code: string, locale: SeoLocale): Promise<string | null | undefined> => {
    const [{ readFile, stat }, { resolve }] = await Promise.all([import('node:fs/promises'), import('node:path')])
    const texts = (root: string) => resolve(root, 'assets/text')
    for (const root of ['.output/public', 'public']) {
      const text = await readFile(resolve(texts(root), locale, type, `${code}.md`), 'utf8').catch(() => undefined)
      if (text !== undefined) return text
      if (await stat(texts(root)).catch(() => undefined)) return null
    }
    return undefined
  })

/** One code's page. The code comes from the address: a file is read only for a code a list holds. */
export async function readClassificationCodePage(type: ClassificationType, rawCode: string, locale: SeoLocale): Promise<ClassificationCodePage> {
  const code = normalizeClassificationCode(rawCode)
  if (!/^\d+(\.\d+)*$/u.test(code)) return { status: 'missing' }
  const { apiList, tree } = await readTree(type, locale)
  const place = classificationHierarchy({ tree, code })
  if (!place) return { status: apiList ? 'missing' : 'unknown' }
  return {
    status: 'found',
    hierarchy: {
      node: place.node.parent ? { ...entry(place.node), parent: place.node.parent } : entry(place.node),
      parents: place.parents.map(entry),
      children: place.children.map(entry),
      siblings: place.siblings.map(entry),
    },
    description: await readDescription(type, code, locale),
  }
}

/** A list page's chapters. */
export async function readClassificationChapters(type: ClassificationType, locale: SeoLocale): Promise<ServedClassificationChapters> {
  return (await readTree(type, locale)).tree.map(entry)
}
