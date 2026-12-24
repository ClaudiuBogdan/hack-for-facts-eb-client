import { createIsomorphicFn } from '@tanstack/react-start'
import { getAllEconomicClassifications, getAllFunctionalClassifications } from '@/lib/api/labels'
import type { ClassificationEntry, ClassificationNode, ClassificationType, FlatClassification } from '@/types/classification-explorer'
import { buildClassificationTree, classificationHierarchy, getAllClassifications, mergeClassifications } from './classification-explorer-utils'
import { normalizeClassificationCode } from './classification-page-facts'
import type { ServedClassificationChapters, ServedClassificationCode } from './classification-served'
import type { SeoLocale } from './page-head'
import { createKeptSideRead } from './ssr/kept-side-read'

/**
 * What the server's render of a classification page draws: the same names and codes as the page itself, which writes
 * the API's list over the site's own (`mergeClassifications`). Read on the server only.
 */

type ApiList = readonly Pick<FlatClassification, 'code' | 'name'>[]

export type ClassificationCodePage =
  | { readonly status: 'found'; readonly hierarchy: ServedClassificationCode; readonly description: string | null }
  /** Neither list holds the code. */
  | { readonly status: 'missing' }
  /** The site's own list does not hold the code and the API's was not read: the browser asks again. */
  | { readonly status: 'unknown' }

/** How long a render waits for the API's list; it can do without it. */
export const API_LIST_WAIT_MS = 800

const READ_API_LIST: Readonly<Record<ClassificationType, (signal?: AbortSignal) => Promise<ApiList>>> = {
  functional: getAllFunctionalClassifications,
  economic: getAllEconomicClassifications,
}

// The API's lists change with the budget's nomenclature: an hour is short for them.
const readApiList = createKeptSideRead<ApiList>({ keepMs: 60 * 60_000, waitMs: API_LIST_WAIT_MS, isWhole: (list) => list.length > 0 })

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

/** The page's own text on a code, from the site's public files (`.output/public` of a built server, `public` of a checkout). */
const readDescription = createIsomorphicFn()
  .client(async (_type: ClassificationType, _code: string, _locale: SeoLocale): Promise<string | null> => null)
  .server(async (type: ClassificationType, code: string, locale: SeoLocale): Promise<string | null> => {
    const [{ readFile }, { resolve }] = await Promise.all([import('node:fs/promises'), import('node:path')])
    const name = `assets/text/${locale}/${type}/${code}.md`
    return readFile(resolve('.output/public', name), 'utf8')
      .catch(() => readFile(resolve('public', name), 'utf8'))
      .catch(() => null)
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
