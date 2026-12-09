import { useLocation } from '@tanstack/react-router'
import { Landmark, ThumbsDown, ThumbsUp } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { DeferredLandingSearch } from '@/features/landing/components/search/deferred-landing-search'
import { hubChamberVotesSearch } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentFreshness, useParliamentHub, useParliamentVotes } from '@/features/parliament/hooks/use-parliament-data'
import { formatSyncDate, formatVoteDayLong, getChamberLabel, toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import { formatParliamentVoteDay } from '@/features/parliament/lib/freshness-format'
import { countedNoun } from '@/features/parliament/lib/list-surface-theme'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { ParliamentVoteSummary } from '@/schemas/parliament'
import { WayBackLine } from './navigation.elements'
import { ProtoLink, voteKey } from './navigation.state'

/**
 * The main page's head in the front-door language: way-home line, two-line headline, a lede computed from the
 * data, the latest votes of each chamber, the source line with the dates the API gives.
 *
 * No shortcuts row: the section bar does that work. The search is the site's own, scoped to Parliament.
 */

// The hubs' row classes (`justice-rows.tsx`): no shared ranked-rows part links to a vote.
// A vote with no served date is given 1 January 1970 by the data layer; such a date is not printed.
export const LIST_CLASS = 'divide-y divide-border/70 border-y border-border/70'
export const ROW_CLASS = 'group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1 py-2.5 transition-colors hover:bg-muted/40'

/**
 * For and against as a thumb up and a thumb down in the voting colours (owner, 9 December 2026): the colours of the
 * vote cards and the vote page, green for and red against. The shape and the hidden word carry the meaning too, not
 * the colour alone. A vote with no published counts says so and prints no zeroes.
 */
function VoteTally({ vote }: { readonly vote: ParliamentVoteSummary }) {
  if (vote.outcome === 'necunoscut') return <span className="whitespace-nowrap text-right text-xs text-muted-foreground">Rezultat nepublicat</span>
  return (
    <span className="flex items-center gap-3 whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
      <span className="inline-flex items-center gap-1">
        <ThumbsUp aria-hidden="true" className="size-4 text-parliament-commons" />
        <span className="sr-only">pentru</span>
        {vote.tally.pentru}
      </span>
      <span className="inline-flex items-center gap-1">
        <ThumbsDown aria-hidden="true" className="size-4 text-parliament-senate" />
        <span className="sr-only">împotrivă</span>
        {vote.tally.impotriva}
      </span>
    </span>
  )
}

/**
 * The site's search, scoped to Parliament's three kinds of record (deputies and senators, bills, committees), as
 * the hubs scope theirs (owner, 9 December 2026). A result opens its page. It takes focus on arrival only on a
 * desktop and only at the top of the page, as the hubs' searches do.
 */
export function ParliamentSearchField({ className }: { readonly className?: string }) {
  const isMobile = useIsMobile()
  const { hash } = useLocation()
  return (
    <DeferredLandingSearch
      className={className}
      docTypes={['member', 'bill', 'committee']}
      fixedScope={{ label: 'Parlament', Icon: Landmark }}
      placeholder="Nume, proiect, comisie…"
      autoFocus={!isMobile && !hash}
      scrollToTopOnFocus={isMobile}
    />
  )
}

/** The two latest votes of one chamber: the same read today's main page makes (four rows), two shown. */
export function ChamberVotes({ chamber, idPrefix }: { readonly chamber: 'camera' | 'senat'; readonly idPrefix: string }) {
  const { data, isLoading, isError } = useParliamentVotes(hubChamberVotesSearch(chamber))
  const headingId = `${idPrefix}-${chamber}`
  return (
    <div>
      <h3 id={headingId} className="text-xs font-medium text-muted-foreground">
        {getChamberLabel(chamber)}
      </h3>
      {isLoading ? (
        <HubPending rows={2} className="mt-2" />
      ) : isError || !data ? (
        <p className="mt-2 text-sm text-muted-foreground">Voturile nu au putut fi încărcate.</p>
      ) : data.votes.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Niciun vot înregistrat.</p>
      ) : (
        <ol aria-labelledby={headingId} className={cn('mt-2', LIST_CLASS)}>
          {data.votes.slice(0, 2).map((vote) => (
            <li key={vote.voteId}>
              <ProtoLink to={{ screen: 'vot', vote: voteKey(toVoteDetailChamberParam(vote.chamber), vote.voteId) }} className={ROW_CLASS}>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm font-medium text-foreground group-hover:underline">{vote.title}</span>
                  {vote.heldAt.startsWith('1970-01-01') ? null : <span className="mt-0.5 block text-xs text-muted-foreground">{formatVoteDayLong(vote.heldAt)}</span>}
                </span>
                <VoteTally vote={vote} />
              </ProtoLink>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** The latest votes of both chambers, as a card. Drawn in the head, or under the bar on a phone. */
export function LatestVotesPanel({ idPrefix, className }: { readonly idPrefix: string; readonly className?: string }) {
  return (
    <section aria-labelledby={`${idPrefix}-title`} className={cn('border bg-background p-5 shadow-sm sm:p-6', className)}>
      <h2 id={`${idPrefix}-title`} className="text-sm font-semibold text-foreground">
        Ultimele voturi din plen
      </h2>
      <div className="mt-4 space-y-5">
        <ChamberVotes chamber="camera" idPrefix={idPrefix} />
        <ChamberVotes chamber="senat" idPrefix={idPrefix} />
      </div>
      <ProtoLink to={{ screen: 'sectiune', section: 'voturi' }} className={SHOW_MORE_CLASS}>
        Toate voturile<span aria-hidden="true">&nbsp;→</span>
      </ProtoLink>
    </section>
  )
}

/**
 * `panelFromLg`: the votes panel sits in the head only from `lg`; below that the page draws it under the bar, so
 * the bar stays inside a phone's first screen. `barPinnedAbove`: the section bar is pinned above the head.
 */
export function MainPageHead({ latticeId, panelFromLg, barPinnedAbove }: { readonly latticeId: string; readonly panelFromLg: boolean; readonly barPinnedAbove: boolean }) {
  const hub = useParliamentHub()
  const freshness = useParliamentFreshness()
  const counts = hub.data?.memberCountByChamber
  const lastLoaded = freshness.data?.lastLoadedAt
  const latestVote = formatParliamentVoteDay(freshness.data?.latestVoteDate)

  return (
    <section className="relative border-b">
      <TwoLayerLattice idPrefix={latticeId} />
      <RuledFrame marker="hero" className={cn('lg:pb-24 lg:pt-20', panelFromLg ? 'py-8 sm:py-12' : 'py-12 sm:py-16')}>
        <CornerTicks />
        <div className={cn('grid grid-cols-1 items-start lg:grid-cols-12 lg:gap-8', panelFromLg ? 'gap-6' : 'gap-10')}>
          <div className="min-w-0 lg:col-span-7">
            <WayBackLine look="hub" />
            <h1 className="mt-5 text-[clamp(2.2rem,8vw+0.6rem,2.75rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl">
              Parlamentul
              <br />
              României
            </h1>
            <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
              {counts ? `${String(counts.camera)} ${countedNoun(counts.camera, 'deputat', 'deputați')} și ${String(counts.senat)} ${countedNoun(counts.senat, 'senator', 'senatori')}. ` : null}
              Cum votează, ce proiecte de lege dezbat și ce spun în plen, din datele publice ale celor două camere.
            </p>
            {/* On a phone the field brings itself to the top when focused; under a pinned bar it stops below the bar. */}
            <ParliamentSearchField className={cn('mt-6 sm:mt-7', barPinnedAbove && 'scroll-mt-14')} />
          </div>
          <div className={cn('min-w-0 lg:col-span-5', panelFromLg && 'hidden lg:block')}>
            <LatestVotesPanel idPrefix="proto-head-votes" />
          </div>
          <p className="min-w-0 text-sm text-muted-foreground lg:absolute lg:inset-x-8 lg:bottom-6">
            Surse: <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
            {lastLoaded ? `, date încărcate la ${formatSyncDate(lastLoaded)}` : null}
            {latestVote ? `, ultimul vot înregistrat: ${latestVote}` : null}{' '}
            <HubInfoNote label="Despre actualitatea datelor">
              Data de mai sus este a ultimei încărcări a tabelelor Parlamentului. Nu toate sursele sunt la fel de recente: fiecare secțiune își arată propriile date.
            </HubInfoNote>
          </p>
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}
