import { useLocation } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Vote } from 'lucide-react'
import { DeferredLandingSearch } from '@/features/landing/components/search/deferred-landing-search'
import { useIsMobile } from '@/hooks/use-mobile'
import { electionsHrefOf } from '../lib/front-door'

/**
 * The front door's search, as the legislation hub's (`HubHeadSearch`): the site's field with its scope worn as a
 * pill, held to the places (the UATs' city halls: `isUat` on the server, as the landing's „Primării" chip). A place
 * opens its county on the Hartă view until the place page lands. It takes focus on arrival only at the top of the
 * page and never on a phone. A module of its own, as procurement's, so the search loads with the head alone.
 */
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
