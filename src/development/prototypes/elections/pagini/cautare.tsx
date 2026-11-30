import { useLocation } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Vote } from 'lucide-react'
import { DeferredLandingSearch } from '@/features/landing/components/search/deferred-landing-search'
import { useIsMobile } from '@/hooks/use-mobile'
import { ROMANIA_COUNTIES } from '@/lib/territory-counties'
import type { EntitySearchHit } from '@/schemas/entity-search'

/**
 * The front door's search, as the legislation hub's (`HubHeadSearch`): the site's field with the scope worn as a
 * pill, held to the places (the UATs' city halls, `isUat` on the server, as the landing's „Primării" chip). Until
 * the place page lands (`/alegeri/loc/<SIRUTA>`), a place opens its county on the Hartă view, which draws the
 * county's localities. A module of its own, as procurement's, so the search loads with the head alone.
 */

/** A county's name as the index writes it, folded: no diacritics, no case, no „Județul", Bucharest by its name. */
const fold = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^judetul\s+/u, '')
    .replace(/^municipiul\s+/u, '')
    .trim()

const COUNTY_BY_NAME = new Map(ROMANIA_COUNTIES.map((county) => [fold(county.nameRo), county.code]))

/** Where a city hall opens: its county on the Hartă view; `null` keeps any other result's own page. */
export function electionsHrefOf(hit: EntitySearchHit): string | null {
  if (!hit.isUat || !hit.countyName) return null
  const code = COUNTY_BY_NAME.get(fold(hit.countyName))
  return code ? `/alegeri/analize?tip=harta&judet=${code}` : null
}

export function ElectionsHeadSearch() {
  const isMobile = useIsMobile()
  const { hash } = useLocation()
  return (
    <DeferredLandingSearch
      docTypes={['organization']}
      // Places only: a court or the Treasury named after a city is not where anyone voted.
      isUat
      fixedScope={{ label: t`Alegeri`, Icon: Vote }}
      // Short, as legislation's: beside the pill a 390px phone has room for about twelve letters.
      placeholder={t`Localitatea ta…`}
      autoFocus={!isMobile && !hash}
      scrollToTopOnFocus={isMobile}
      hrefOf={electionsHrefOf}
    />
  )
}
