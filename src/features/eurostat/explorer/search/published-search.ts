import { skipToken, useInfiniteQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { translationSchema } from '../../dataset/translation'
import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { fetchPublicApi } from '@/lib/api/ssr-visitor'
import { CATALOGUE_SEARCH_KEY, RELEASE_ID } from '../release'
import {
  normalize,
  officialUrl,
  planSearch,
  rankByTerms,
  toProduct,
  type Product,
  type SearchPlan,
} from './catalog-data'

const PAGE_ROWS = 25
/** The most the API gives. For translated words, since part of a page can be false matches that are left out. */
const CHECKED_ROWS = 100
/** Fewer rows than this and the search goes on, to the next page or the next words. */
const ENOUGH_ROWS = 10
/** Then a short list is shown as it is, with more on request. */
const MAX_REQUESTS = 6
/** The longest text the API takes. A cut word still matches: the API looks for parts of words. */
const LONGEST_TEXT = 200
/** How long the results of a closed search are kept. After that the latest catalogue is asked again. */
const KEPT_MS = 5 * 60_000
/** No text asks for every dataset. */
const WHOLE_CATALOGUE: SearchPlan = { codes: [], steps: [{ q: '' }] }

const itemSchema = z.object({
  code: z.string().min(1),
  title: z.string(),
  sourceUrl: z.string(),
  available: z.boolean(),
  metadata: z.object({
    unofficialRo: translationSchema,
    paths: z.array(z.string()),
    hasRomania: z.boolean().nullable(),
    hasUnion: z.boolean().nullable(),
    start: z.string().nullable(),
    end: z.string().nullable(),
  }),
})

const responseSchema = z.object({
  publication: z.string().regex(RELEASE_ID),
  searchVersion: z.union([z.literal('original'), z.string().regex(RELEASE_ID)]).optional(),
  items: z.array(itemSchema),
  next: z.number().int().positive().nullable(),
  /** The size of the catalogue: only on the first page of an empty `q`. Never guessed when the API leaves it out. */
  total: z.number().int().nonnegative().nullish(),
})

function fromItem({ code, title, sourceUrl, available, metadata }: z.infer<typeof itemSchema>): Product {
  return toProduct({
    code,
    title,
    url: officialUrl(code, sourceUrl),
    start: metadata.start ?? '',
    end: metadata.end ?? '',
    metadata,
    paths: metadata.paths,
    hasRomania: metadata.hasRomania,
    hasUnion: metadata.hasUnion,
    isAvailable: available,
  })
}

interface PageRequest {
  /** Undefined asks the latest catalogue, whose answer names the publication. */
  readonly publication?: string
  readonly searchVersion?: string
  readonly q: string
  readonly limit: number
  readonly after: number
  readonly signal: AbortSignal
}

async function fetchPage({ publication, searchVersion, q, limit, after, signal }: PageRequest) {
  const params = new URLSearchParams({
    q: q.slice(0, LONGEST_TEXT),
    limit: String(limit),
  })
  if (publication !== undefined) params.set('publication', publication)
  if (searchVersion !== undefined) params.set('searchVersion', searchVersion)
  if (after > 0) params.set('after', String(after))
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/eurostat/search?${params}`, {
    signal,
    referrerPolicy: API_FETCH_REFERRER_POLICY,
  })
  if (!response.ok) throw new Error(`Eurostat catalogue search failed (${response.status})`)
  const page = responseSchema.parse(await response.json())
  // One list never joins two publications: an offset in one means nothing in another.
  if (publication !== undefined && page.publication !== publication) {
    throw new Error('Eurostat catalogue search answered from another publication')
  }
  if (searchVersion !== undefined && page.searchVersion !== searchVersion) {
    throw new Error('Eurostat catalogue search answered from another translation')
  }
  if (page.next !== null && page.next <= after) throw new Error('Eurostat catalogue search did not move forward')
  return {
    publication: page.publication,
    searchVersion: page.searchVersion,
    products: page.items.map(fromItem),
    next: page.next,
    total: page.total ?? undefined,
  }
}

interface Cursor {
  /** The source-only index or the reviewed translation chosen on the first request. */
  readonly searchVersion?: string
  /** The one that answered first. Every later request of the same list names it. */
  readonly publication?: string
  /** The place in the plan. */
  readonly step: number
  readonly after: number
  /** Codes already listed: the steps of a plan find some of the same datasets. */
  readonly seen: readonly string[]
}

const START: Cursor = { step: 0, after: 0, seen: [] }

interface ResultPage {
  readonly publication?: string
  readonly products: readonly Product[]
  /** The size of the whole catalogue. A search has none: its steps overlap and drop false matches. */
  readonly total?: number
  readonly next: Cursor | null
}

const planOf = (text: string): SearchPlan => (text.trim() === '' ? WHOLE_CATALOGUE : planSearch(text))

/** Follows the plan of a query from `cursor` until there are enough new rows to show. */
async function searchPublished({
  text,
  cursor,
  signal,
}: {
  readonly text: string
  readonly cursor: Cursor
  readonly signal: AbortSignal
}): Promise<ResultPage> {
  const plan = planOf(text)
  const { codes, steps } = plan
  const seen = new Set(cursor.seen)
  const products: Product[] = []
  let { publication, searchVersion } = cursor
  let total: number | undefined
  const ask = async (request: Pick<PageRequest, 'q' | 'limit' | 'after'>) => {
    const page = await fetchPage({ ...request, publication, searchVersion, signal })
    publication = page.publication
    searchVersion = page.searchVersion
    return page
  }
  const add = (product: Product) => {
    if (seen.has(product.code)) return
    seen.add(product.code)
    products.push(product)
  }

  // Only the first page starts with nothing listed.
  if (seen.size === 0 && codes.length > 0) {
    // The API puts an exact code first. The first answer names the publication that the others are asked from.
    const askCode = (q: string) => ask({ q, limit: 1, after: 0 })
    const first = await askCode(codes[0])
    const named = [first, ...(await Promise.all(codes.slice(1).map(askCode)))]
    named.forEach((page, index) => page.products.filter(({ code }) => code.toLowerCase() === codes[index]).forEach(add))
  }

  let { step, after } = cursor
  for (let request = 0; step < steps.length && products.length < ENOUGH_ROWS; request += 1) {
    // A broad translation can match many unrelated words. Bound even an empty page.
    if (request >= MAX_REQUESTS) break
    const { q, terms } = steps[step]
    const limit = terms ? CHECKED_ROWS : PAGE_ROWS
    const page = await ask({ q, limit, after })
    // Only the first answer has it, and a short first page is followed by a second one.
    if (plan === WHOLE_CATALOGUE) total ??= page.total
    // The API finds parts of words, such as "rent" in "current": a translation counts only as a word of its own.
    const rows = terms ? rankByTerms(page.products, terms) : page.products
    rows.forEach(add)
    if (page.next === null) {
      step += 1
      after = 0
    } else {
      after = page.next
    }
  }
  return {
    publication,
    products,
    total,
    next: step < steps.length ? { publication, searchVersion, step, after, seen: [...seen] } : null,
  }
}

const NO_PRODUCTS: readonly Product[] = []

interface PublishedSearch {
  readonly text: string
  readonly enabled: boolean
  /** The publication the address of the main page pins. */
  readonly pin?: string
}

/**
 * The datasets of the latest published catalogue that answer `text`, or of the pinned one; every dataset, when it is
 * empty. The release of the charts has no part in it. A list keeps the publication it started from, so its rows never
 * move under the reader.
 */
export function usePublishedSearch({ text, enabled, pin }: PublishedSearch) {
  const isSearchable = enabled && planOf(text).steps.length > 0
  const result = useInfiniteQuery({
    queryKey: [...CATALOGUE_SEARCH_KEY, normalize(text), pin ?? 'latest'],
    queryFn: isSearchable ? ({ pageParam, signal }) => searchPublished({ text, cursor: pageParam, signal }) : skipToken,
    initialPageParam: pin === undefined ? START : { ...START, publication: pin },
    getNextPageParam: (last: ResultPage) => last.next,
    staleTime: Infinity,
    gcTime: KEPT_MS,
    networkMode: 'always',
    retry: false,
  })

  return {
    products: result.data?.pages.flatMap((page) => page.products) ?? NO_PRODUCTS,
    /** The catalogue the rows come from. */
    publication: result.data?.pages[0]?.publication,
    /** Only for the whole catalogue, and only when the API says it. */
    total: result.data?.pages[0]?.total,
    /** Nothing was asked, or the answer is here. */
    isSuccess: !isSearchable || result.data !== undefined,
    isPending: isSearchable && result.isPending,
    /** Only for the first page; a later one that fails leaves the rows before it. */
    isError: isSearchable && result.isLoadingError,
    isFetching: result.isFetching,
    retry: () => void result.refetch(),
    hasMore: result.hasNextPage,
    isLoadingMore: result.isFetchingNextPage,
    hasMoreError: result.isFetchNextPageError,
    loadMore: () => void result.fetchNextPage(),
  }
}
