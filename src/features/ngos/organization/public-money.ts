import { useQuery, type UseQueryOptions } from '@tanstack/react-query'
import { fetchCompanyProcurement, type CompanyProcurement } from '@/features/procurement/api/procurement-company-read'
import { procurementSupplierSliceQueryOptions } from '@/features/procurement/hooks/use-procurement-data'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { toCompanyProcurementRead, type CompanyDirectRead, type CompanyProcurementRead } from '@/features/private-companies/lib/company-procurement-read'
import { fetchNgoBuyerDirect, fetchNgoPnrrProjects, type NgoBuyerDirectRead, type NgoPnrrRead } from './public-money-api'

/**
 * The public money linked to an NGO's CUI, as the profile's band reads it:
 * three reads, each on its own and optional (`public-money-api.ts`), and
 * which of them the band draws.
 */

export type Part<T> = { readonly status: 'pending' } | { readonly status: 'failed'; readonly retry: () => void } | { readonly status: 'ready'; readonly value: T }

export interface NgoPublicMoney {
  readonly pnrr: Part<NgoPnrrRead>
  readonly supplier: Part<CompanyProcurementRead>
  readonly buyer: Part<NgoBuyerDirectRead>
}

function partOf<T, R = T>(query: { readonly data: T | undefined; readonly isError: boolean; readonly refetch: () => unknown }, map: (value: T) => R): Part<R> {
  if (query.data !== undefined) return { status: 'ready', value: map(query.data) }
  if (query.isError) return { status: 'failed', retry: () => void query.refetch() }
  return { status: 'pending' }
}

const FIVE_MINUTES = 5 * 60 * 1000

/** A query that never runs, for a profile with no CUI: outside every watched root. */
const IDLE = { queryFn: () => Promise.reject(new Error('no CUI')), enabled: false } as const

/** The three reads, each on its own; none without a CUI (a profile read by registry number may have none). */
export function useNgoPublicMoney(cui: string | null): NgoPublicMoney {
  const enabled = cui !== null
  const pnrr = useQuery({
    queryKey: ['ngo-profile', 'pnrr-projects', cui],
    queryFn: ({ signal }) => fetchNgoPnrrProjects(cui ?? '', signal),
    enabled,
    staleTime: FIVE_MINUTES,
    retry: 1,
  })
  // The company profile's own read (and cache entry), D6 included: direct purchases and contract awards as a supplier.
  // Without a CUI no procurement query is made at all: an entry under `procurement`, even a disabled one, starts the
  // publication watch.
  const supplierOptions: UseQueryOptions<CompanyProcurement, Error, CompanyProcurement, readonly unknown[]> =
    cui !== null
      ? // The same cache entry as the company profile's (`procurementSupplierSliceQueryOptions`): its key, its read, its D6 cache.
        { queryKey: procurementSupplierSliceQueryOptions(cui).queryKey, queryFn: ({ signal }) => fetchCompanyProcurement(cui, signal), ...DA_QUERY_CACHE }
      : { ...IDLE, queryKey: ['ngo-profile', 'no-cui', 'supplier'] }
  const supplier = useQuery(supplierOptions)
  // The buyer's direct purchases follow the direct-purchase rules (D6): under the watched `procurement` root, so a
  // republish purges and re-reads them, and kept only while shown.
  const buyerOptions: UseQueryOptions<NgoBuyerDirectRead, Error, NgoBuyerDirectRead, readonly unknown[]> =
    cui !== null
      ? { queryKey: ['procurement', 'ngo-buyer-direct', cui], queryFn: ({ signal }) => fetchNgoBuyerDirect(cui, signal), ...DA_QUERY_CACHE, retry: 1 }
      : { ...IDLE, queryKey: ['ngo-profile', 'no-cui', 'buyer'] }
  const buyer = useQuery(buyerOptions)
  return { pnrr: partOf(pnrr, (value) => value), supplier: partOf(supplier, toCompanyProcurementRead), buyer: partOf(buyer, (value) => value) }
}

/**
 * The institution route takes a CUI of up to 12 digits (`/procurement/institutions/$cui`, as the contract awards'
 * `caBuyerShown`): any other code — a 13-digit personal code above all — is neither linked nor printed.
 */
export function institutionCode(code: string | null): string | null {
  return code !== null && /^\d{1,12}$/u.test(code) ? code : null
}

export type PublicMoneyBlock = 'pnrr' | 'supplier' | 'buyer'

export interface SupplierContracts {
  /** Every contract-award record SEAP lists with the NGO as a winner, framework agreements included: the API's one total. */
  readonly records: number
  /** The first day the API serves contract awards from; the records run to `dataAsOf`. */
  readonly floor: string
  readonly dataAsOf: string
}

/**
 * What the supplier read established, part by part: the direct purchases and
 * the contract awards only where a part answered with records (a withheld code
 * answers nothing), and whether a part could not be read. A failed part never
 * stands for a record.
 */
export function supplierFacts(read: CompanyProcurementRead): {
  readonly direct: CompanyDirectRead | null
  readonly contracts: SupplierContracts | null
  readonly failed: boolean
} {
  const directPart = read.directAcquisitions
  const direct =
    !read.directWithheld && directPart.status === 'ready' && ((directPart.value.stats.count ?? 0) > 0 || directPart.value.topAuthorities.length > 0 || directPart.value.recent.length > 0)
      ? directPart.value
      : null
  const awards = read.contracts.status === 'ready' ? read.contracts.value : null
  const contracts: SupplierContracts | null =
    awards && awards.count > 0
      ? { records: awards.count, floor: awards.floor, dataAsOf: awards.dataAsOf }
      : null
  const failed = (!read.directWithheld && directPart.status === 'failed') || read.contracts.status === 'failed'
  return { direct, contracts, failed }
}

/**
 * The blocks to draw: a read that lists records, or one that failed (said
 * quietly, with no link: a failure establishes nothing). Pending draws nothing
 * yet; an answer of none draws nothing; a withheld supplier code draws nothing.
 */
export function publicMoneyBlocks(money: NgoPublicMoney): readonly PublicMoneyBlock[] {
  const blocks: PublicMoneyBlock[] = []
  const { pnrr, supplier, buyer } = money
  if (pnrr.status === 'failed' || (pnrr.status === 'ready' && (pnrr.value.total > 0 || pnrr.value.projects.length > 0))) blocks.push('pnrr')
  if (supplier.status === 'failed') blocks.push('supplier')
  else if (supplier.status === 'ready') {
    const facts = supplierFacts(supplier.value)
    if (facts.direct || facts.contracts || facts.failed) blocks.push('supplier')
  }
  if (buyer.status === 'failed' || (buyer.status === 'ready' && buyer.value.purchases > 0)) blocks.push('buyer')
  return blocks
}

/** Whether every read has answered or failed: until then a band of none is not yet known. */
export function publicMoneySettled(money: NgoPublicMoney): boolean {
  return money.pnrr.status !== 'pending' && money.supplier.status !== 'pending' && money.buyer.status !== 'pending'
}
