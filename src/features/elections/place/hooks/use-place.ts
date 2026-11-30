import { queryOptions, useQuery } from '@tanstack/react-query'
import { electionsPlaceKeys } from '../../lib/elections-catalog-keys'
import { fetchPlaceBallots, fetchPlaceIdentity, fetchPlaceTurnouts } from '../api/place-api'
import type { PlaceIdentity, PlaceTurnout } from '../lib/place'

/** The figures move only with a new publication. */
const STALE_TIME = 10 * 60 * 1000

export const placeIdentityQueryOptions = (siruta: string) =>
  queryOptions({ queryKey: electionsPlaceKeys.identity(siruta), queryFn: ({ signal }) => fetchPlaceIdentity(siruta, signal), staleTime: STALE_TIME })

/** The place, seeded from the server's read when it succeeded. */
export function usePlaceIdentity(siruta: string, initialData?: PlaceIdentity) {
  return useQuery({ ...placeIdentityQueryOptions(siruta), ...(initialData ? { initialData } : {}) })
}

/** The place's turnout at every election (name-free), seeded from the server's read; idle until the place is known. */
export function usePlaceTurnouts(place: PlaceIdentity | undefined, initialData?: Readonly<Record<string, PlaceTurnout | null>>) {
  return useQuery({
    queryKey: electionsPlaceKeys.turnouts(place?.siruta ?? ''),
    queryFn: ({ signal }) => (place ? fetchPlaceTurnouts(place, signal) : Promise.reject(new Error('No place'))),
    enabled: place !== undefined,
    ...(initialData ? { initialData } : {}),
    staleTime: STALE_TIME,
  })
}

/** The place's vote rows with the candidates' names: read in the browser only, never in a server seed. */
export function usePlaceBallots(place: PlaceIdentity | undefined) {
  return useQuery({
    queryKey: electionsPlaceKeys.ballots(place?.siruta ?? ''),
    queryFn: ({ signal }) => (place ? fetchPlaceBallots(place, signal) : Promise.reject(new Error('No place'))),
    enabled: place !== undefined,
    staleTime: STALE_TIME,
  })
}
