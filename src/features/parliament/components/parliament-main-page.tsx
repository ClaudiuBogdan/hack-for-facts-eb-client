import { useEffect, useRef } from 'react'
import { getRouteApi } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { CalendarDays, ScrollText, UsersRound, Vote } from 'lucide-react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { HomeSectionNav } from '@/features/procurement/components/home/home-chrome'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { useParliamentMainFigures } from '../hooks/use-parliament-main-figures'
import { ParliamentAgendaBand, ParliamentAllPagesBand, ParliamentBillsBand, ParliamentMembersBand, ParliamentVotesBand } from './parliament-main-bands'
import { ParliamentMainFigures } from './parliament-main-figures'
import { ParliamentMainHead } from './parliament-main-head'
import { ParliamentToTopButton } from './parliament-to-top-button'

const mainRoute = getRouteApi('/parlament/')

/** The page's own bands, in their order (owner, 10 Dec 2026: the order of the day first, then the votes). */
function pageSections(): readonly HomeSection[] {
  return [
    { id: 'agenda', label: t`Ordinea de zi`, icon: CalendarDays },
    { id: 'voturi', label: t`Voturi`, icon: Vote },
    { id: 'proiecte', label: t`Proiecte de lege`, icon: ScrollText },
    { id: 'grupuri', label: t`Parlamentari`, icon: UsersRound },
  ]
}

/**
 * The Parliament main page (owner, 10 Dec 2026, variant b of the `main-head` prototype). No Parliament section bar:
 * the six lists are "Sau mergi direct la" links in the head and cards at the end; the lists keep their bar. The head
 * keeps the latest votes from `lg`; under it, the figures, then the hubs' pinned in-page bar for the page's own bands:
 * the order of the day opened, the latest votes as their list draws them, bills, members, and the six lists.
 *
 * The figures' window comes from the route's loader data, so the server's seeded reads and the browser ask under the
 * same key.
 */
export function ParliamentMainPage() {
  const rootRef = useRef<HTMLDivElement>(null)
  const { windowStart } = mainRoute.useLoaderData()
  const figures = useParliamentMainFigures(windowStart)
  // On a client-side navigation the figures arrive after the first scan: flipping this arms them, so they count up.
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), figures.state !== 'pending')
  useEffect(() => () => stopCounting(), [])

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <RevealStyles />
      <SmearFilters />
      <ParliamentMainHead />
      <ParliamentMainFigures read={figures} />
      <HomeSectionNav title={t`Parlament`} sections={pageSections()} />
      <ParliamentAgendaBand />
      <ParliamentVotesBand />
      <ParliamentBillsBand />
      <ParliamentMembersBand />
      <ParliamentAllPagesBand />
      <ParliamentToTopButton />
    </div>
  )
}
