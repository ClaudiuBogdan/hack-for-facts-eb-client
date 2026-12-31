import type { GrainFigures } from '@/features/procurement/lib/buyer-model'

/**
 * A profile with its direct purchases counted as their money is. SEAP's
 * records hold offers a firm refused, ones that expired and values not
 * confirmed: the API counts them among the records (`count`) and leaves them
 * out of the lei, whose own number of purchases is `valued`. A page that says
 * „a făcut N achiziții, de X lei" has to say the second.
 */
export function countedDirect<P extends { readonly direct: Pick<GrainFigures, 'count' | 'valued'> }>(profile: P): P {
  return profile.direct.valued === null ? profile : { ...profile, direct: { ...profile.direct, count: profile.direct.valued } }
}

/** The period's records that are no counted purchase; null when either number is unknown, or when there are none. */
export function uncountedDirect(direct: Pick<GrainFigures, 'count' | 'valued'>): number | null {
  if (direct.count === null || direct.valued === null) return null
  return direct.count > direct.valued ? direct.count - direct.valued : null
}
