import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import type { ElectionsAnalyticsView } from '@/schemas/elections-search'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { CountySeatLinks } from '../../place/components/county-seat-links'
import { EVENT_SEARCH, KINDS, analyticsSearch, daysOf, familyName, isAnnulledEvent } from '../lib/front-door'
import { BandPending } from './front-door-parts'

/** One election as a link: its year, or its first day where its kind has two that year; an annulled one says so. */
function EventLink({ event, twice }: { readonly event: ElectionEvent; readonly twice: boolean }) {
  const format = useAnalyticsFormat()
  const first = daysOf(event)[0]
  const day = first ? new Intl.DateTimeFormat(format.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${first.ballotDate}T00:00:00Z`)) : null
  const shown = twice && day ? day : String(event.year)
  const annulled = isAnnulledEvent(event)
  return (
    <Link
      to="/alegeri/$electionKey"
      params={{ electionKey: event.eventKey }}
      search={EVENT_SEARCH}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-1.5 text-sm tabular-nums text-foreground underline-offset-4 hover:bg-muted/60 hover:underline sm:min-h-8"
      aria-label={`${familyName(event.family)} ${shown}${annulled ? `, ${t`anulate`}` : ''}`}
    >
      {shown}
      {annulled ? <span className="text-xs text-muted-foreground">{t`anulate`}</span> : null}
    </Link>
  )
}

/**
 * Every election in the data (owner, 30 November 2026: by kind): one row per kind with its count, each year a link
 * to the election's page, oldest first. The list the page held before folds into this band.
 */
export function AllElectionsBand({ events, pending, complete }: { readonly events: readonly ElectionEvent[] | undefined; readonly pending: boolean; readonly complete: boolean }) {
  // The band stands while its read loads or fails: the pinned bar links to it from the first render.
  if (!events) {
    return (
      <HomeBand id="toate" labelledBy="alegeri-toate-titlu">
        <HubSectionHead titleId="alegeri-toate-titlu" title={t`Toate alegerile`} />
        {pending ? (
          <BandPending>{t`Aici apar toate alegerile din date, pe feluri, fiecare cu pagina ei.`}</BandPending>
        ) : (
          <p className="mt-10 text-sm text-muted-foreground">{t`Nu am putut citi lista alegerilor. Reîncearcă peste câteva secunde.`}</p>
        )}
      </HomeBand>
    )
  }
  const days = events.reduce((sum, event) => sum + event.occurrences.length, 0)
  const elections = plural(events.length, { one: '# alegere', few: '# alegeri', other: '# de alegeri' })
  const ballotDays = plural(days, { one: '# scrutin', few: '# scrutine', other: '# de scrutine' })
  return (
    <HomeBand id="toate" labelledBy="alegeri-toate-titlu">
      <HubSectionHead
        titleId="alegeri-toate-titlu"
        title={t`Toate alegerile`}
        lede={
          complete
            ? t`${elections} și referendumuri, cu ${ballotDays}. Fiecare an duce la pagina alegerii, cu toate cursele ei.`
            : t`Primele ${elections} din date; lista nu a putut fi citită întreagă. Fiecare an duce la pagina alegerii.`
        }
      />
      <dl className="mt-10 divide-y border-y" data-testid="alegeri-toate">
        {KINDS.map((kind) => {
          const list = events.filter((event) => event.family === kind).sort((a, b) => (daysOf(a)[0]?.ballotDate ?? '').localeCompare(daysOf(b)[0]?.ballotDate ?? ''))
          if (list.length === 0) return null
          return (
            <div key={kind} className="grid grid-cols-1 gap-2 py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6">
              <dt className="text-sm font-medium text-foreground sm:pt-1.5">
                {familyName(kind)}
                <span className="ml-2 font-normal tabular-nums text-muted-foreground">{list.length}</span>
              </dt>
              <dd className="-mx-1.5 flex flex-wrap items-center gap-x-0.5 gap-y-0.5">
                {list.map((event) => (
                  <EventLink key={event.eventKey} event={event} twice={list.filter((item) => item.year === event.year).length > 1} />
                ))}
              </dd>
            </div>
          )
        })}
      </dl>
    </HomeBand>
  )
}

const START: readonly { readonly tip: ElectionsAnalyticsView; readonly dupa: string; readonly title: () => string; readonly text: () => string }[] = [
  { tip: 'curse', dupa: 'stranse', title: () => t`Cele mai strânse curse la primărie`, text: () => t`Diferența dintre primii doi, în fiecare localitate.` },
  { tip: 'partide', dupa: 'timp', title: () => t`Partidele din 1990 încoace`, text: () => t`Ponderea fiecărui partid la fiecare alegere, cu familiile politice legate.` },
  { tip: 'partide', dupa: 'castiguri', title: () => t`Ce a câștigat fiecare partid`, text: () => t`Voturi și mandate câștigate sau pierdute între două alegeri.` },
  { tip: 'mandate', dupa: 'judete', title: () => t`Primăriile, pe județe`, text: () => t`Mandatele de primar și de consilier, județ cu județ.` },
  { tip: 'prezenta', dupa: 'judete', title: () => t`Prezența, pe județe`, text: () => t`Câți au votat în fiecare județ, la fiecare alegere care o publică.` },
  { tip: 'prezenta', dupa: 'strainatate', title: () => t`Votul din străinătate`, text: () => t`Câți au votat în afara țării și ce pondere au avut.` },
]

/** Six places to start, each one view and section of the analytics page, as the legislation hub's; then the county seats, each its own page. */
export function StartBand() {
  return (
    <section aria-labelledby="alegeri-start-titlu" className="border-b">
      <RuledFrame className="py-14 sm:py-20">
        <HubSectionHead titleId="alegeri-start-titlu" title={t`De aici poți începe`} />
        <ul className="mt-8 grid gap-px border bg-border/70 sm:grid-cols-2 lg:grid-cols-3" data-testid="alegeri-start">
          {START.map((card) => (
            <li key={`${card.tip}-${card.dupa}`}>
              <StartLink tip={card.tip} dupa={card.dupa}>
                <span className="block pr-6 text-base font-semibold tracking-tight text-foreground">{card.title()}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{card.text()}</span>
                <ArrowUpRight aria-hidden="true" className="absolute right-4 top-5 size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
              </StartLink>
            </li>
          ))}
        </ul>
        <CountySeatLinks className="mt-8" />
      </RuledFrame>
    </section>
  )
}

function StartLink({ tip, dupa, children }: { readonly tip: ElectionsAnalyticsView; readonly dupa: string; readonly children: ReactNode }) {
  return (
    <Link to="/alegeri/analize" search={analyticsSearch(tip, dupa) as never} className="group relative block h-full bg-background p-5 transition-colors hover:bg-muted/40">
      {children}
    </Link>
  )
}
