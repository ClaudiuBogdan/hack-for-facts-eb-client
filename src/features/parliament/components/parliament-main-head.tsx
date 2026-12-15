import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ThumbsDown, ThumbsUp } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HUB_SHORTCUT_LINK_CLASS, HubLoadError, HubPending, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { SupportedLocale } from '@/lib/i18n'
import type { ParliamentVoteSummary } from '@/schemas/parliament'
import { hubChamberVotesSearch } from '../hooks/parliament-hub-queries'
import { useParliamentFreshness, useParliamentHub, useParliamentVotes } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { formatSyncDate, formatVoteDayLong, getRecordTitle, toVoteDetailChamberParam } from '../lib/formatting'
import { formatParliamentVoteDay } from '../lib/freshness-format'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { PARLIAMENT_ROW_CLASS, PARLIAMENT_ROWS_CLASS } from '../lib/parliament-main-theme'
import { PARLIAMENT_LIST_SECTIONS } from '../lib/parliament-sections'
import { ChamberMark } from './chamber-mark'

/** A vote's served day; a vote the API serves no date for prints none. */
function servedVoteDay(heldAt: string | null, locale: SupportedLocale): string | null {
  return heldAt ? formatVoteDayLong(heldAt, locale) : null
}

/**
 * For and against as a thumb up and a thumb down in the voting colours (owner, 9 Dec 2026): green for, red against,
 * the colours of the vote cards and the vote page. The shape and the hidden word carry the meaning too. A vote with no
 * published counts says so and prints no zeroes.
 */
function VoteTally({ vote }: { readonly vote: ParliamentVoteSummary }) {
  if (vote.outcome === 'necunoscut') return <span className="whitespace-nowrap text-right text-xs text-muted-foreground">{t`Rezultat nepublicat`}</span>
  return (
    <span className="flex items-center gap-3 whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
      <span className="inline-flex items-center gap-1">
        <ThumbsUp aria-hidden="true" className="size-4 text-parliament-commons" />
        <span className="sr-only">{t({ message: 'pentru', context: 'vote tally: in favour' })}</span>
        {vote.tally.pentru}
      </span>
      <span className="inline-flex items-center gap-1">
        <ThumbsDown aria-hidden="true" className="size-4 text-parliament-senate" />
        <span className="sr-only">{t({ message: 'împotrivă', context: 'vote tally: against' })}</span>
        {vote.tally.impotriva}
      </span>
    </span>
  )
}

/** The two latest votes of one chamber: the read the main page has always made (four rows), two shown. */
function ChamberVotes({ chamber, idPrefix }: { readonly chamber: 'camera' | 'senat'; readonly idPrefix: string }) {
  const { data, isLoading, isError, refetch } = useParliamentVotes(hubChamberVotesSearch(chamber))
  const locale = useParliamentLocale()
  const headingId = `${idPrefix}-${chamber}`
  return (
    <div>
      <h3 id={headingId} className="text-xs font-medium text-muted-foreground">
        <ChamberMark chamber={chamber} className="text-xs text-muted-foreground" />
      </h3>
      {data ? (
        data.votes.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{t`Niciun vot înregistrat.`}</p>
        ) : (
          <ol aria-labelledby={headingId} className={cn('mt-2', PARLIAMENT_ROWS_CLASS)}>
            {data.votes.slice(0, 2).map((vote) => {
              const day = servedVoteDay(vote.heldAt, locale)
              return (
                <li key={vote.voteId}>
                  <Link
                    to="/parlament/voturi/$chamber/$voteId"
                    params={{ chamber: toVoteDetailChamberParam(vote.chamber), voteId: vote.voteId }}
                    search={parliamentSiteKeys as never}
                    className={PARLIAMENT_ROW_CLASS}
                  >
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium text-foreground group-hover:underline">{getRecordTitle(vote)}</span>
                      {day ? <span className="mt-0.5 block text-xs text-muted-foreground">{day}</span> : null}
                    </span>
                    <VoteTally vote={vote} />
                  </Link>
                </li>
              )
            })}
          </ol>
        )
      ) : isError ? (
        <div className="mt-2">
          <HubLoadError onRetry={() => void refetch()} />
        </div>
      ) : isLoading ? (
        <HubPending rows={2} className="mt-2" />
      ) : null}
    </div>
  )
}

/** The latest votes of both chambers, as a card: in the head from `lg`. */
export function ParliamentLatestVotesPanel({ idPrefix, className }: { readonly idPrefix: string; readonly className?: string }) {
  return (
    <section aria-labelledby={`${idPrefix}-title`} className={cn('border bg-background p-5 shadow-sm sm:p-6', className)}>
      <h2 id={`${idPrefix}-title`} className="text-sm font-semibold text-foreground">
        <Trans>Ultimele voturi din plen</Trans>
      </h2>
      <div className="mt-4 space-y-5">
        <ChamberVotes chamber="camera" idPrefix={idPrefix} />
        <ChamberVotes chamber="senat" idPrefix={idPrefix} />
      </div>
      <Link to="/parlament/voturi" search={parliamentSiteKeys as never} className={SHOW_MORE_CLASS}>
        <Trans>Toate voturile</Trans>
        <span aria-hidden="true">&nbsp;→</span>
      </Link>
    </section>
  )
}

/** "330 de deputați și 136 de senatori." — the seats served for the current legislature. */
function SeatsSentence({ camera, senat }: { readonly camera: number; readonly senat: number }) {
  const deputies = plural(camera, { one: '# deputat', few: '# deputați', other: '# de deputați' })
  const senators = plural(senat, { one: '# senator', few: '# senatori', other: '# de senatori' })
  return <>{t`${deputies} și ${senators}.`} </>
}

/**
 * The six lists, in the section bar's order, as the hubs link their other pages (owner, 10 Dec 2026: the lists left the
 * main page's bar for its head). Each list is named by its bar name, the bills by their list's title ("Proiecte" alone
 * is the PNRR's projects). Each link keeps only the language.
 */
function ListShortcuts() {
  const { i18n } = useLingui()
  return (
    // The legislation and elections hubs' row: the label on its own line on a phone, then the links wrap.
    <nav aria-label={t`Scurtături`} className="mt-6 flex flex-wrap items-baseline gap-x-4 sm:mt-7 sm:gap-x-5 sm:gap-y-1.5" data-parliament-shortcuts>
      <span className="basis-full text-sm text-muted-foreground sm:basis-auto">{t`Sau mergi direct la`}</span>
      {PARLIAMENT_LIST_SECTIONS.map((section) => (
        <Link key={section.id} to={section.path} search={parliamentSiteKeys as never} className={HUB_SHORTCUT_LINK_CLASS}>
          {i18n._(section.id === 'proiecte' ? section.title : section.label)}
        </Link>
      ))}
    </nav>
  )
}

/**
 * The main page's head in the front-door language (owner, 9 Dec 2026; variant b of `main-head`, 10 Dec 2026): the
 * way home, the two-line headline, a sentence with the seats served, the six lists as "Sau mergi direct la", the
 * source line with the dates the API gives, and the latest votes of each chamber (from `lg`; on a phone the votes band
 * shows them). No search field: it comes back once the site search opens bill and member results on the right page.
 */
export function ParliamentMainHead() {
  const hub = useParliamentHub()
  const freshness = useParliamentFreshness()
  const locale = useParliamentLocale()
  const counts = hub.data?.memberCountByChamber
  const lastLoaded = freshness.data?.lastLoadedAt
  const latestVote = formatParliamentVoteDay(freshness.data?.latestVoteDate, locale)

  return (
    <section className="relative border-b">
      <TwoLayerLattice idPrefix="parlament-main" />
      <RuledFrame marker="hero" className="py-8 sm:py-12 lg:pb-24 lg:pt-20">
        <CornerTicks />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-7">
            <HubWayHome here={t`Parlament`} />
            <h1 tabIndex={-1} className="mt-5 text-[clamp(2.2rem,8vw+0.6rem,2.75rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl focus:outline-none">
              <Trans>
                Parlamentul
                <br />
                României
              </Trans>
            </h1>
            <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
              {counts ? <SeatsSentence camera={counts.camera} senat={counts.senat} /> : null}
              <Trans>Cum votează, ce proiecte de lege dezbat și ce spun în plen, din datele publice ale celor două camere.</Trans>
            </p>
            <ListShortcuts />
          </div>
          <div className="hidden min-w-0 lg:col-span-5 lg:block">
            <ParliamentLatestVotesPanel idPrefix="parlament-head-votes" />
          </div>
          <p className="min-w-0 text-sm text-muted-foreground lg:absolute lg:inset-x-8 lg:bottom-6">
            {t`Surse:`} <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
            {lastLoaded ? t`, date încărcate la ${formatSyncDate(lastLoaded, locale)}` : null}
            {latestVote ? t`, ultimul vot înregistrat: ${latestVote}` : null}{' '}
            <HubInfoNote label={t`Despre actualitatea datelor`}>
              <Trans>
                Data de mai sus este a ultimei încărcări a tabelelor Parlamentului. Nu toate sursele sunt la fel de recente: fiecare secțiune își arată
                propriile date.
              </Trans>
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
