import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Trans } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { AnalyticsUrlSearch } from '@/features/procurement/lib/analytics-model'
import { startSearches } from '@/features/procurement/lib/home-links'

/** The band the front door ended with until 29 December 2026. Three ways into the analytics page; each card opens exactly the answer it names. */
export function HomeStartBand({ year }: { readonly year: number }) {
  const searches = startSearches(year)
  return (
    <section aria-labelledby="procurement-home-start-title">
      <RuledFrame className="py-14 sm:py-20">
        <HubSectionHead titleId="procurement-home-start-title" title={<Trans>De aici poți începe</Trans>} />
        <div className="mt-8" data-reveal>
          <ul className="grid gap-px border bg-border/70 sm:grid-cols-3">
            <StartCard
              search={searches.awards}
              title={<Trans>Contractele atribuite în {year}</Trans>}
              body={<Trans>Fiecare contract, cu instituția, firmele câștigătoare și valoarea publicată.</Trans>}
            />
            <StartCard
              search={searches.frameworks}
              title={<Trans>Acordurile-cadru din {year}</Trans>}
              body={<Trans>Plafoanele în care instituțiile cumpără apoi, fără o nouă licitație: un maxim posibil, nu o cheltuială.</Trans>}
            />
            <StartCard
              search={searches.rankings}
              title={<Trans>Clasamente</Trans>}
              body={<Trans>Instituțiile, firmele și categoriile, după număr și valoare, pe ani.</Trans>}
            />
          </ul>
        </div>
      </RuledFrame>
    </section>
  )
}

function StartCard({ search, title, body }: { readonly search: AnalyticsUrlSearch; readonly title: ReactNode; readonly body: ReactNode }) {
  return (
    <li>
      <Link to="/procurement/analytics" search={search} className="block h-full bg-background p-5 transition-colors hover:bg-muted/40">
        <span className="block text-base font-semibold tracking-tight text-foreground">{title}</span>
        <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{body}</span>
      </Link>
    </li>
  )
}
