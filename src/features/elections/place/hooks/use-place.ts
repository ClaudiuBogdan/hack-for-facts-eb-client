import { queryOptions, useQuery } from '@tanstack/react-query'
import { electionsPlaceKeys } from '../../lib/elections-catalog-keys'
import { fetchPlaceBallots, fetchPlaceIdentity, fetchPlaceTurnouts } from '../api/place-api'
import type { PlaceBatch, PlaceIdentity, PlaceTurnout } from '../lib/place'

/** The figures move only with a new publication. */
const STALE_TIME = 10 * 60 * 1000

export const placeIdentityQueryOptions = (siruta: string) =>
  queryOptions({ queryKey: electionsPlaceKeys.identity(siruta), queryFn: ({ signal }) => fetchPlaceIdentity(siruta, signal), staleTime: STALE_TIME })

/** The place, seeded from the server's read when it succeeded. */
export function usePlaceIdentity(siruta: string, initialData?: PlaceIdentity) {
  return useQuery({ ...placeIdentityQueryOptions(siruta), enabled: typeof window !== 'undefined', ...(initialData ? { initialData } : {}) })
}

/** The place's base turnout (name-free), seeded from the server's read; idle until the place is known. */
export function usePlaceTurnouts(place: PlaceIdentity | undefined, initialData?: Readonly<Record<string, PlaceTurnout | null>>) {
  return useQuery({
    queryKey: electionsPlaceKeys.turnouts(place?.siruta ?? ''),
    queryFn: ({ signal }) => (place ? fetchPlaceTurnouts(place, signal) : Promise.reject(new Error('No place'))),
    enabled: place !== undefined,
    ...(initialData ? { initialData } : {}),
    staleTime: STALE_TIME,
  })
}

/** Each family can load and retry without discarding the other families' results. */
export function usePlaceBallots(place: PlaceIdentity | undefined, batch: PlaceBatch) {
  const read = useQuery({
    queryKey: [...electionsPlaceKeys.ballots(place?.siruta ?? ''), batch],
    queryFn: ({ signal }) => (place ? fetchPlaceBallots(place, batch, signal) : Promise.reject(new Error('No place'))),
    enabled: typeof window !== 'undefined' && place !== undefined,
    staleTime: STALE_TIME,
  })
  return { data: read.data?.ballots, turnouts: read.data?.turnouts, pending: read.isPending, failed: read.isError, retry: () => void read.refetch() }
}
