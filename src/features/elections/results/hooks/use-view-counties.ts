import { useMapCounties, usePresidentMap, useReferendumCounties } from '../../analytics/hooks/use-elections-analytics'
import { isPresidentBallot, isReferendumBallot } from '../../analytics/lib/map-ballots'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import type { View } from '../lib/election-views'
import { mayoraltyCounties, partyCounties, presidentCounties, referendumCounties, type CountyResults } from '../lib/view-counties'

export type CountiesRead = { readonly state: 'served'; readonly results: CountyResults } | { readonly state: 'pending' } | { readonly state: 'error'; readonly retry: () => void }

/** Whether a result can be drawn by county at all: said before anything is read, never as an empty map. */
export const hasCounties = (view: View): boolean => view.ballot !== null || view.source.kind === 'mayoralties'

/** A result's counties. Nothing is read until the section is near (`enabled`); the mayoralties are in the edition already read. */
export function useViewCounties(view: View, edition: MayoraltyEdition | undefined, enabled: boolean): CountiesRead {
  const { ballot, rows } = view
  const isMayoralty = view.source.kind === 'mayoralties'
  const asked = enabled && !isMayoralty && ballot !== null ? ballot : undefined
  const president = usePresidentMap(asked && isPresidentBallot(asked) ? asked : undefined)
  const referendum = useReferendumCounties(asked && isReferendumBallot(asked) ? asked : undefined)
  const party = useMapCounties(asked && !isPresidentBallot(asked) && !isReferendumBallot(asked) ? asked : undefined)
  if (isMayoralty) return edition ? { state: 'served', results: mayoraltyCounties(edition, rows) } : { state: 'pending' }
  if (president.data) return { state: 'served', results: presidentCounties(president.data, rows) }
  if (referendum.data) return { state: 'served', results: referendumCounties(referendum.data.counties, rows) }
  if (party.data) return { state: 'served', results: partyCounties(party.data, rows) }
  const failed = [president, referendum, party].find((read) => read.isError)
  return failed ? { state: 'error', retry: () => void failed.refetch() } : { state: 'pending' }
}
