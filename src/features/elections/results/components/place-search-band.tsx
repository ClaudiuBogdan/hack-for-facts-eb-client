import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Vote } from 'lucide-react'
import { DeferredLandingSearch } from '@/features/landing/components/search/deferred-landing-search'
import { electionsHrefOf } from '../../front-door/lib/front-door'
import { CountySeatLinks } from '../../place/components/county-seat-links'
import { ResultBand } from './result-frame'

/**
 * A local election's first question: how one's own place voted. The hub's search, held to localities (it never takes the
 * focus here), then the county seats as links (`withSeats`): not on by-elections, when most of them did not vote.
 */
export function PlaceSearchBand({ withSeats }: { readonly withSeats: boolean }) {
  return (
    <ResultBand id="localitate" title={<Trans>Cum s-a votat la tine</Trans>} lede={<Trans>Caută o localitate pentru primar, consilii și toate celelalte alegeri de acolo.</Trans>}>
      <div className="max-w-xl">
        <DeferredLandingSearch docTypes={['organization']} isUat fixedScope={{ label: t`Alegeri`, Icon: Vote }} placeholder={t`Localitatea ta…`} autoFocus={false} scrollToTopOnFocus={false} hrefOf={electionsHrefOf} />
      </div>
      {withSeats ? <CountySeatLinks className="mt-6" /> : null}
    </ResultBand>
  )
}
