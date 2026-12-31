import { skipToken, useInfiniteQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { getApiBaseUrl } from '@/config/env'
import { API_FETCH_REFERRER_POLICY } from '@/lib/api/fetch-options'
import { fetchPublicApi } from '@/lib/api/ssr-visitor'
import { normalize, officialUrl, planSearch, rankByTerms, toProduct, type Product } from './catalog-data'

const PAGE_ROWS = 25
/** The most the API gives. For translated words, since part of a page can be false matches that are left out. */
const CHECKED_ROWS = 100
/** Fewer rows than this and the search goes on, to the next page or the next words. */
const ENOUGH_ROWS = 10
/** Then a short list is shown as it is, with more on request. */
const MAX_REQUESTS = 6
/** The longest text the API takes. A cut word still matches: the API looks for parts of words. */
const LONGEST_TEXT = 200

const itemSchema = z.object({
  code: z.string().min(1),
  title: z.string(),
  sourceUrl: z.string(),
  available: z.boolean(),
  metadata: z.object({
    paths: z.array(z.string()),
    hasRomania: z.boolean().nullable(),
    hasUnion: z.boolean().nullable(),
    start: z.string().nullable(),
    end: z.string().nullable(),
  }),
})

const responseSchema = z.object({
  publication: z.string(),
  items: z.array(itemSchema),
  next: z.number().int().positive().nullable(),
})

function fromItem({ code, title, sourceUrl, available, metadata }: z.infer<typeof itemSchema>): Product {
  return toProduct({
    code,
    title,
    url: officialUrl(code, sourceUrl),
    start: metadata.start ?? '',
    end: metadata.end ?? '',
    paths: metadata.paths,
    hasRomania: metadata.hasRomania,
    hasUnion: metadata.hasUnion,
    isAvailable: available,
  })
}

interface PageRequest {
  readonly publication: string
  readonly q: string
  readonly limit: number
  readonly after: number
  readonly signal: AbortSignal
}

async function fetchPage({ publication, q, limit, after, signal }: PageRequest) {
  const params = new URLSearchParams({
    q: q.slice(0, LONGEST_TEXT),
    publication,
    limit: String(limit),
  })
  if (after > 0) params.set('after', String(after))
  const response = await fetchPublicApi(`${getApiBaseUrl()}/api/v1/eurostat/search?${params}`, {
    signal,
    referrerPolicy: API_FETCH_REFERRER_POLICY,
  })
  if (!response.ok) throw new Error(`Eurostat catalogue search failed (${response.status})`)
  const page = responseSchema.parse(await response.json())
  // The rows stand beside charts of the pinned publication, so another one is an error, never a substitute.
  if (page.publication !== publication) throw new Error('Eurostat catalogue search answered from another publication')
  if (page.next !== null && page.next <= after) throw new Error('Eurostat catalogue search did not move forward')
  return { products: page.items.map(fromItem), next: page.next }
}

interface Cursor {
  /** The place in the plan. */
  readonly step: number
  readonly after: number
  /** Codes already listed: the steps of a plan find some of the same datasets. */
  readonly seen: readonly string[]
}

const START: Cursor = { step: 0, after: 0, seen: [] }

interface ResultPage {
  readonly products: readonly Product[]
  readonly next: Cursor | null
}

/** Follows the plan of a query from `cursor` until there are enough new rows to show. */
async function searchPublished({
  publication,
  text,
  cursor,
  signal,
}: {
  readonly publication: string
  readonly text: string
  readonly cursor: Cursor
  readonly signal: AbortSignal
}): Promise<ResultPage> {
  const { codes, steps } = planSearch(text)
  const seen = new Set(cursor.seen)
  const products: Product[] = []
  const add = (product: Product) => {
    if (seen.has(product.code)) return
    seen.add(product.code)
    products.push(product)
  }

  // Only the first page starts with nothing listed.
  if (seen.size === 0) {
    // The API puts an exact code first.
    const named = await Promise.all(codes.map((q) => fetchPage({ publication, q, limit: 1, after: 0, signal })))
    named.forEach((page, index) => page.products.filter(({ code }) => code.toLowerCase() === codes[index]).forEach(add))
  }

  let { step, after } = cursor
  for (let request = 0; step < steps.length && products.length < ENOUGH_ROWS; request += 1) {
    // A broad translation can match many unrelated words. Bound even an empty page.
    if (request >= MAX_REQUESTS) break
    const { q, terms } = steps[step]
    const limit = terms ? CHECKED_ROWS : PAGE_ROWS
    const page = await fetchPage({ publication, q, limit, after, signal })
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
    products,
    next: step < steps.length ? { step, after, seen: [...seen] } : null,
  }
}

const NO_PRODUCTS: readonly Product[] = []

/** The datasets of a publication that answer `text`. A publication never changes, so neither do its results. */
export function usePublishedSearch(publication: string | undefined, text: string) {
  const isSearchable = planSearch(text).steps.length > 0
  const result = useInfiniteQuery({
    queryKey: ['eurostat', 'catalog-search', publication, normalize(text)],
    queryFn:
      publication === undefined || !isSearchable
        ? skipToken
        : ({ pageParam, signal }) => searchPublished({ publication, text, cursor: pageParam, signal }),
    initialPageParam: START,
    getNextPageParam: (last: ResultPage) => last.next,
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  })

  return {
    products: result.data?.pages.flatMap((page) => page.products) ?? NO_PRODUCTS,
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
