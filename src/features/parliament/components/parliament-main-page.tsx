import { useEffect, useRef } from 'react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { ParliamentAgendaBand, ParliamentBillsBand, ParliamentMembersBand } from './parliament-main-bands'
import { ParliamentLatestVotesPanel, ParliamentMainHead } from './parliament-main-head'
import { ParliamentSectionBar } from './parliament-section-bar'

/**
 * The Parliament main page, in the front-door look (owner, 9 Dec 2026; prototype `main-page`, variant `sub`): the
 * head, then the section bar, which pins once the head has scrolled past. On a phone the latest votes come under the
 * bar, so the bar stays inside the first screen. Then the bands in the bar's order: bills, members by group, the
 * order of the day. Transcripts and committees have no read here; they stay bar entries.
 */
export function ParliamentMainPage() {
  const rootRef = useRef<HTMLDivElement>(null)
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), true)
  useEffect(() => () => stopCounting(), [])

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <RevealStyles />
      <SmearFilters />
      <ParliamentMainHead />
      <ParliamentSectionBar />
      <RuledFrame className="border-b py-6 lg:hidden">
        <ParliamentLatestVotesPanel idPrefix="parlament-band-votes" />
      </RuledFrame>
      <ParliamentBillsBand />
      <ParliamentMembersBand />
      <ParliamentAgendaBand />
    </div>
  )
}
