import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HUB_BILLS_SEARCH } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentBills, useParliamentFreshness, useParliamentHub, useParliamentVotes } from '@/features/parliament/hooks/use-parliament-data'
import { formatSyncDate, formatVoteDayLong, getVoteChamberLabel, toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import { formatParliamentVoteDay } from '@/features/parliament/lib/freshness-format'
import { HomeBand, SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_SHORTCUT_LINK_CLASS, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { ParliamentVoteSummary } from '@/schemas/parliament'
import { SectionBar, WayBackLine } from './navigation.elements'
import { ProtoLink, SECTIONS, voteKey, type NavModel } from './navigation.state'

/**
 * The main page in the front-door language of /national-budget, /procurement and /justice: the lattice head with
 * the way-home line, a two-line headline, a lede computed from the data, the shortcuts, a panel on the right and
 * the source line; then the figures and one band. Only the head and the first band are drawn: what the page shows
 * below is decided after the navigation.
 *
 * No search box: Parliament search was last published on 1 September, so the head does not offer it as current.
 */

// The hubs' row classes (`justice-rows.tsx`): no shared ranked-rows part links to a vote.
const LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
const ROW_CLASS = 'group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1 py-2.5 transition-colors hover:bg-muted/40'

function VoteRow({ vote }: { readonly vote: ParliamentVoteSummary }) {
  return (
    <li>
      <ProtoLink to={{ screen: 'vot', vote: voteKey(toVoteDetailChamberParam(vote.chamber), vote.voteId) }} className={ROW_CLASS}>
        <span className="min-w-0">
          <span className="line-clamp-2 text-sm font-medium text-foreground group-hover:underline">{vote.title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {getVoteChamberLabel(vote.chamber)} · {formatVoteDayLong(vote.heldAt)}
          </span>
        </span>
        <span className="text-right">
          <span className="block text-sm font-semibold tabular-nums text-foreground">
            {vote.tally.pentru} – {vote.tally.impotriva}
          </span>
          <span className="block text-xs text-muted-foreground">pentru – împotrivă</span>
        </span>
      </ProtoLink>
    </li>
  )
}

/** The head's panel: the five latest votes of both chambers, one first page of five rows. */
function LatestVotesPanel() {
  const { data, isLoading, isError } = useParliamentVotes({ page: 1, pageSize: 5 })
  return (
    <section aria-labelledby="proto-latest-votes" className="border bg-background p-5 shadow-sm sm:p-6">
      <h2 id="proto-latest-votes" className="text-sm font-semibold text-foreground">
        Ultimele voturi din plen
      </h2>
      {isLoading ? (
        <HubPending rows={5} className="mt-4" />
      ) : isError || !data ? (
        <p className="mt-4 text-sm text-muted-foreground">Voturile nu au putut fi încărcate. Lista completă rămâne disponibilă.</p>
      ) : (
        <ol className={cn('mt-4', LIST_CLASS)}>
          {data.votes.map((vote) => (
            <VoteRow key={vote.voteId} vote={vote} />
          ))}
        </ol>
      )}
      <ProtoLink to={{ screen: 'sectiune', section: 'voturi' }} className={SHOW_MORE_CLASS}>
        Toate voturile<span aria-hidden="true">&nbsp;→</span>
      </ProtoLink>
    </section>
  )
}

/** The first band: the four bills that moved last, each row opening today's bill page. */
function BillsBand() {
  const { data, isLoading, isError } = useParliamentBills(HUB_BILLS_SEARCH)
  return (
    <HomeBand id="proiecte" labelledBy="proto-bills-title">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="min-w-0 lg:col-span-5">
          <HubSectionHead
            titleId="proto-bills-title"
            title="Proiecte de lege"
            lede="Proiectele care s-au mișcat cel mai recent în Camera Deputaților și în Senat, cu etapa în care se află."
          />
        </div>
        <div className="min-w-0 lg:col-span-7" data-reveal>
          {isLoading ? (
            <HubPending rows={4} />
          ) : isError || !data ? (
            <p className="text-sm text-muted-foreground">Proiectele de lege nu au putut fi încărcate.</p>
          ) : (
            <ol className={LIST_CLASS}>
              {data.bills.map((bill) => (
                <li key={bill.billId}>
                  <Link to="/parlament/proiecte/$billId" params={{ billId: bill.billId }} className={ROW_CLASS}>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium text-foreground group-hover:underline">{bill.title}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {bill.number} · {bill.currentStageLabel}
                      </span>
                    </span>
                    <span className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">{formatVoteDayLong(bill.lastUpdatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          <ProtoLink to={{ screen: 'sectiune', section: 'proiecte' }} className={SHOW_MORE_CLASS}>
            Toate proiectele de lege<span aria-hidden="true">&nbsp;→</span>
          </ProtoLink>
        </div>
      </div>
    </HomeBand>
  )
}

function sectionLink(section: 'grupuri') {
  return function SectionLink(label: ReactNode, className: string) {
    return (
      <ProtoLink to={{ screen: 'sectiune', section }} className={className}>
        {label}
      </ProtoLink>
    )
  }
}

export function MainPageHub({ model }: { readonly model: NavModel }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), true)
  useEffect(() => () => stopCounting(), [])

  const hub = useParliamentHub()
  const freshness = useParliamentFreshness()
  const counts = hub.data?.memberCountByChamber
  const groups = hub.data?.groups ?? []
  const lastLoaded = freshness.data?.lastLoadedAt
  const latestVote = formatParliamentVoteDay(freshness.data?.latestVoteDate)

  const facts: readonly HubFact[] = counts
    ? [
        { key: 'camera', value: counts.camera, digits: 0, label: 'Deputați', note: 'locuri ocupate la Camera Deputaților', link: sectionLink('grupuri') },
        { key: 'senat', value: counts.senat, digits: 0, label: 'Senatori', note: 'locuri ocupate la Senat', link: sectionLink('grupuri') },
        {
          key: 'grupuri-camera',
          value: groups.filter((group) => group.chamber === 'camera').length,
          digits: 0,
          label: 'Grupuri la Cameră',
          note: 'grupuri parlamentare în legislatura curentă',
          link: sectionLink('grupuri'),
        },
        {
          key: 'grupuri-senat',
          value: groups.filter((group) => group.chamber === 'senat').length,
          digits: 0,
          label: 'Grupuri la Senat',
          note: 'grupuri parlamentare în legislatura curentă',
          link: sectionLink('grupuri'),
        },
      ]
    : []

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <RevealStyles />
      <SmearFilters />
      <section className="relative border-b">
        <TwoLayerLattice idPrefix={`proto-parlament-${model}`} />
        <RuledFrame marker="hero" className="py-12 sm:py-16 lg:pb-24 lg:pt-20">
          <CornerTicks />
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8">
            <div className="min-w-0 lg:col-span-7">
              <WayBackLine look="hub" />
              <h1 className="mt-5 text-[clamp(2.2rem,8vw+0.6rem,2.75rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl">
                Parlamentul
                <br />
                României
              </h1>
              <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
                {counts ? `${counts.camera} de deputați și ${counts.senat} de senatori. ` : null}
                Cum votează, ce proiecte de lege dezbat și ce spun în plen, din datele publice ale celor două camere.
              </p>
              {model === 'b' ? null : (
                <nav aria-label="Secțiunile Parlamentului" className="mt-6 sm:mt-7">
                  <span className="block text-sm text-muted-foreground sm:inline sm:align-middle">Mergi direct la</span>
                  <span className="flex flex-wrap gap-x-4 sm:ml-4 sm:inline-flex sm:gap-y-1.5 sm:align-middle">
                    {SECTIONS.map((section) => (
                      <ProtoLink key={section.id} to={{ screen: 'sectiune', section: section.id }} className={HUB_SHORTCUT_LINK_CLASS}>
                        {section.label}
                      </ProtoLink>
                    ))}
                  </span>
                </nav>
              )}
            </div>
            <div className="min-w-0 lg:col-span-5">
              <LatestVotesPanel />
            </div>
            <p className="min-w-0 text-sm text-muted-foreground lg:absolute lg:inset-x-8 lg:bottom-6">
              Surse: <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
              {lastLoaded ? `, date încărcate la ${formatSyncDate(lastLoaded)}` : null}
              {latestVote ? `, ultimul vot înregistrat: ${latestVote}` : null}{' '}
              <HubInfoNote label="Despre actualitatea datelor">
                Data de mai sus este a ultimei încărcări a tabelelor Parlamentului. Nu toate sursele sunt la fel de recente: fiecare listă își arată propriile date.
              </HubInfoNote>
            </p>
          </div>
          <span className="absolute inset-x-0 top-full z-30 mt-px">
            <CruxMarks />
          </span>
        </RuledFrame>
      </section>
      {model === 'b' ? <SectionBar look="hub" /> : null}
      {facts.length > 0 ? (
        <section className="border-b bg-muted/20" aria-label="Cifre-cheie">
          <RuledFrame>
            <HubFiguresBand facts={facts} locale="ro" plain />
          </RuledFrame>
        </section>
      ) : null}
      <BillsBand />
    </div>
  )
}
