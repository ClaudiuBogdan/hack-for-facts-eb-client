/**
 * The procurement card's read: the institution as a buyer in the page's year. Its own module, imported by the
 * connected cards alone, so the enterprises and PNRR views never load the buyer API.
 */
import { useProcurementBuyer } from '@/features/procurement/hooks/use-procurement-buyer'
import { hasAnyRecord, isEmptyYear, type BuyerProfile } from '@/features/procurement/lib/buyer-model'
import type { ReadState } from './entity-connected-data'

type ProfileRead = {
  readonly isPending: boolean
  readonly isError: boolean
  /** Another year's profile, kept while the page's year reads: not this year's, so not shown. */
  readonly isPlaceholderData: boolean
  readonly data: BuyerProfile | undefined
  readonly refetch: () => unknown
}

/**
 * The card's state: no card for a buyer with no purchase in SEAP, or none in the page's year (the procurement view says
 * that one; the main view's card has nothing to show for it). Another year's profile is still reading, never shown under
 * this year's links.
 */
export function procurementState(query: ProfileRead): ReadState<BuyerProfile> {
  if (query.isError) return { kind: 'error', retry: () => void query.refetch() }
  if (query.isPending || query.isPlaceholderData || query.data === undefined) return { kind: 'loading' }
  const profile = query.data
  // A purchase counted this year is one, even when the year series misses the year (its cutoff read failed).
  const counted = (profile.direct.count ?? 0) > 0 || (profile.awards.count ?? 0) > 0
  if (!counted && (!hasAnyRecord(profile) || isEmptyYear(profile))) return { kind: 'none' }
  return { kind: 'ready', data: profile }
}

/**
 * The procurement view's own read (same query), in the browser only, when the cards' gate opens on scroll. The view
 * opened from the card reads again: D6 keeps no direct-purchase read past the part that shows it.
 */
export function useEntityProcurement(cui: string, year: number): ReadState<BuyerProfile> {
  return procurementState(useProcurementBuyer(cui, year))
}
