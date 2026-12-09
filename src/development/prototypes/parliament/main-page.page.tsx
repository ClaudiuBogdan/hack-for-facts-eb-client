import { useEffect, useRef } from 'react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { AgendaBand, BillsBand, MembersBand } from './main-page.bands'
import { LatestVotesPanel, MainPageHead } from './main-page.head'
import { SectionBar } from './navigation.elements'

/** Where the section bar sits on the main page: the one open point of this prototype. */
export type BarPlacement = 'top' | 'under-head'

/**
 * The Parliament main page, front-door look, with the section bar (owner, 9 December 2026).
 *
 *   top         the bar is the first thing on the page, exactly where it is on the six lists
 *   under-head  the bar follows the head, as the hubs' own bars do; on a phone the latest votes move under it,
 *               so the bar stays inside the first screen
 *
 * Under the head: the bands in the bar's order (bills, members, the order of the day). Votes are in the head;
 * stenograms and committees have no read on today's main page and stay as bar entries. No figures band: the two
 * seat counts are in the lede and in the members band, and the lists' totals are estimates past 10,000.
 */
export function MainPage({ bar }: { readonly bar: BarPlacement }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), true)
  useEffect(() => () => stopCounting(), [])

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <RevealStyles />
      <SmearFilters />
      {bar === 'top' ? <SectionBar look="hub" /> : null}
      <MainPageHead latticeId={`proto-parlament-main-${bar}`} panelFromLg={bar === 'under-head'} barPinnedAbove={bar === 'top'} />
      {bar === 'under-head' ? (
        <>
          <SectionBar look="hub" />
          <RuledFrame className="border-b py-6 lg:hidden">
            <LatestVotesPanel idPrefix="proto-band-votes" />
          </RuledFrame>
        </>
      ) : null}
      <BillsBand />
      <MembersBand />
      <AgendaBand />
    </div>
  )
}
