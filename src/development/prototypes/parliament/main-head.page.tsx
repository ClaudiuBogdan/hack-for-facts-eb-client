import { useEffect, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { CalendarDays, ScrollText, UsersRound, Vote } from 'lucide-react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { ParliamentBillsBand, ParliamentMembersBand } from '@/features/parliament/components/parliament-main-bands'
import { ParliamentLatestVotesPanel } from '@/features/parliament/components/parliament-main-head'
import { HomeSectionNav } from '@/features/procurement/components/home/home-chrome'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { AgendaOpenBand, AllPagesBand, VotesRegisterBand } from './main-head.bands'
import { MainHeadFigures, useMainHeadFigures } from './main-head.figures'
import { MainHeadHero } from './main-head.head'

/** Where the figures and the latest votes sit: the one open point between the two variants. */
export type MainHeadVariant = 'a' | 'b'

/** The page's own bands, in their order (owner, 10 Dec 2026: the order of the day first, then the votes). */
function pageSections(): readonly HomeSection[] {
  return [
    { id: 'agenda', label: t`Ordinea de zi`, icon: CalendarDays },
    { id: 'voturi', label: t`Voturi`, icon: Vote },
    { id: 'proiecte', label: t`Proiecte de lege`, icon: ScrollText },
    { id: 'grupuri', label: t`Parlamentari`, icon: UsersRound },
  ]
}

// Two figures in the head's right column, framed as the other hubs' head cards.
const HEAD_CARD_CLASS = 'border bg-background shadow-sm'

/**
 * The Parliament main page with the lists in its head (owner, 10 Dec 2026). No section bar of the six lists: they are
 * "Sau mergi direct la" links in the head, and a closing band at the end. The pinned bar is the hubs' in-page one.
 *
 *   a   figures in the head's right column; the latest votes only as the votes band
 *   b   today's latest votes in the head (from `lg`); the figures in a row under the head, before the pinned bar
 */
export function MainHeadPage({ variant }: { readonly variant: MainHeadVariant }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const figures = useMainHeadFigures()
  // The figures arrive after the first scan: flipping this arms them, so they count up as the hubs' do.
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), figures.facts !== undefined)
  useEffect(() => () => stopCounting(), [])

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']" data-proto-root>
      <RevealStyles />
      <SmearFilters />
      {variant === 'a' ? (
        <MainHeadHero
          latticeId="proto-main-head-a"
          aside={
            <section aria-label={t`Cifre-cheie`} className={HEAD_CARD_CLASS}>
              <MainHeadFigures read={figures} />
            </section>
          }
        />
      ) : (
        <>
          <MainHeadHero latticeId="proto-main-head-b" asideFromLg aside={<ParliamentLatestVotesPanel idPrefix="proto-main-head-votes" />} />
          <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
            <RuledFrame>
              <MainHeadFigures read={figures} pendingClassName="px-0" />
            </RuledFrame>
          </section>
        </>
      )}
      <HomeSectionNav title={t`Parlament`} sections={pageSections()} />
      <AgendaOpenBand />
      <VotesRegisterBand />
      <ParliamentBillsBand />
      <ParliamentMembersBand />
      <AllPagesBand />
    </div>
  )
}
