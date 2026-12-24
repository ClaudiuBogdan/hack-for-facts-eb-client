/** Where an institution is, as a search result and a chosen one say it under the name. */
import { t } from '@lingui/core/macro'

import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { countyOf } from '@/features/ngos/organization/model'
import type { EntitySearchNode } from '@/schemas/entities'
import type { GroupIdentity } from '../api/group-queries'

export type InstitutionPlace = {
  /** The place's own institution: a city hall. */
  readonly isUat: boolean
  readonly locality: string | null
  readonly county: string | null
}

const KIND = /^(?:municipiul|ora[sșş](?:ul)?|comuna)\s+/iu
const COUNTY_WIDE = /^jude[tțţ]ul\s/iu

/** „Primărie · Jud. Cluj" for a place's own institution, as the landing's search says it; „Cluj-Napoca · Jud. Cluj" for any other. */
export function placeText({ isUat, locality, county }: InstitutionPlace): string | null {
  const known = countyOf(county)
  const name = known?.name ?? (county === null ? null : formatEntityDisplayName(county, 'ro'))
  const countyLabel = name === null ? null : known?.code === 'B' ? name : t`Jud. ${name}`
  // București is its own county: said once. „Iași · Jud. Iași" is said in full, or it would read as a county-wide institution's.
  const noTown = locality === null || COUNTY_WIDE.test(locality) || (known?.code === 'B' && countyOf(locality)?.code === 'B')
  const town = noTown ? null : formatEntityDisplayName(locality.replace(KIND, ''), 'ro')
  return [isUat ? t`Primărie` : town, countyLabel].filter(Boolean).join(' · ') || null
}

export const placeOfNode = ({ is_uat, uat }: EntitySearchNode): InstitutionPlace => ({ isUat: is_uat === true, locality: uat?.name ?? null, county: uat?.county_name ?? null })

export const placeOfIdentity = ({ isUat, localityName, countyName }: GroupIdentity): InstitutionPlace => ({ isUat: isUat === true, locality: localityName, county: countyName })
