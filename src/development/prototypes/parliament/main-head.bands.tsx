import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { AgendaNewest } from '@/features/parliament/components/agenda-list-newest'
import { VoteRegister } from '@/features/parliament/components/votes-register-rows'
import { useParliamentAgendas, useParliamentVotes } from '@/features/parliament/hooks/use-parliament-data'
import { parliamentSiteKeys } from '@/features/parliament/lib/parliament-list-address'
import { PARLIAMENT_LIST_SECTIONS, parliamentListSection, type ParliamentListSectionId } from '@/features/parliament/lib/parliament-sections'
import { HomeBand, SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'

/**
 * The prototype's own bands (owner, 10 Dec 2026): the order of the day first, opened as on its list; the votes as the
 * votes list draws them; and a closing band of the six lists. The bills and members bands are today's, imported.
 * Each body tells loading, served-but-empty and failed apart: a failed read never prints "there are none".
 */

// The hubs' band grid, as `parliament-main-bands.tsx`: the head on five columns, the body on seven.
const BAND_GRID = 'grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8'
const EMPTY_CLASS = 'border-y py-4 text-sm text-muted-foreground'

/** Votes shown in the band: about a day of the plenary, never a whole list. */
const VOTES_SHOWN = 8

function Band({
  id,
  title,
  lede,
  more,
  children,
}: {
  readonly id: ParliamentListSectionId
  readonly title: string
  readonly lede: ReactNode
  readonly more: string
  readonly children: ReactNode
}) {
  const titleId = `proto-main-head-${id}-title`
  return (
    <HomeBand id={id} labelledBy={titleId}>
      <div className={BAND_GRID}>
        <div className="min-w-0 lg:col-span-5">
          <HubSectionHead titleId={titleId} title={title} lede={lede} />
        </div>
        <div className="min-w-0 lg:col-span-7" data-reveal>
          {children}
          <Link to={parliamentListSection(id).path} search={parliamentSiteKeys as never} className={SHOW_MORE_CLASS}>
            {more}
            <span aria-hidden="true">&nbsp;→</span>
          </Link>
        </div>
      </div>
    </HomeBand>
  )
}

/**
 * The newest order of the day, opened: the block the agenda list stands on top of its ledger (`AgendaNewest`). The
 * list page features `agendas[0]` of the unfiltered first page, the same read the main page already makes, so the two
 * pages show the same sitting.
 */
export function AgendaOpenBand() {
  const { data, isLoading, isError, refetch } = useParliamentAgendas(1)
  const newest = data?.agendas[0]
  return (
    <Band
      id="agenda"
      title={t`Ordinea de zi`}
      lede={t`Ce și-a propus plenul Camerei Deputaților să ia în discuție. O ordine de zi este un plan, nu o consemnare a ce s-a votat.`}
      more={t`Toate ordinile de zi`}
    >
      {newest ? (
        <AgendaNewest agenda={newest} />
      ) : data ? (
        <p className={EMPTY_CLASS}>{t`Nicio ordine de zi în lista servită.`}</p>
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={6} />
      ) : null}
    </Band>
  )
}

/**
 * The latest votes as the votes list draws them (`VoteRegister`): under their day, then under the chamber, each row
 * with its division number, title, abstentions and the thumbs over the tally bar. One light read, the newest
 * {VOTES_SHOWN} of all chambers together; the list's own read (fifty rows, the paging gate) is left to the list.
 */
export function VotesRegisterBand() {
  const { data, isLoading, isError, refetch } = useParliamentVotes({ page: 1, pageSize: VOTES_SHOWN })
  return (
    <Band
      id="voturi"
      title={t`Ultimele voturi din plen`}
      lede={t`Ce s-a votat în ultimele ședințe ale celor două camere, pe zile: câți au votat pentru, câți împotrivă și câți s-au abținut.`}
      more={t`Toate voturile`}
    >
      {data ? (
        data.votes.length === 0 ? (
          <p className={EMPTY_CLASS}>{t`Niciun vot înregistrat.`}</p>
        ) : (
          <VoteRegister votes={data.votes} byChamber />
        )
      ) : isError ? (
        <HubLoadError onRetry={() => void refetch()} />
      ) : isLoading ? (
        <HubPending rows={VOTES_SHOWN} />
      ) : null}
    </Band>
  )
}

/**
 * The six lists once more at the page's end (owner, 10 Dec 2026: "the view also on the end of main"), as the elections
 * and legislation hubs close on "De aici poți începe": each list's title and its own sentence, today's words.
 */
export function AllPagesBand() {
  const { i18n } = useLingui()
  return (
    <section aria-labelledby="proto-main-head-pages-title" className="border-b">
      <RuledFrame className="py-14 sm:py-20">
        <HubSectionHead titleId="proto-main-head-pages-title" title={t`Toate paginile Parlamentului`} />
        <ul className="mt-8 grid gap-px border bg-border/70 sm:grid-cols-2 lg:grid-cols-3" data-reveal>
          {PARLIAMENT_LIST_SECTIONS.map((section) => (
            <li key={section.id}>
              <Link to={section.path} search={parliamentSiteKeys as never} className="group relative block h-full bg-background p-5 transition-colors hover:bg-muted/40">
                <span className="block pr-6 text-base font-semibold tracking-tight text-foreground">{i18n._(section.title)}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{i18n._(section.lede)}</span>
                <ArrowUpRight aria-hidden="true" className="absolute right-4 top-5 size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </RuledFrame>
    </section>
  )
}
