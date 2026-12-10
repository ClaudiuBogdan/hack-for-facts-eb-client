import parliamentHeader1280 from '@/features/parliament/assets/header-parliament-allegory-1280.webp'
import parliamentHeader768 from '@/features/parliament/assets/header-parliament-allegory-768.webp'
import { ParliamentHubSection } from '@/features/parliament/components/parliament-hub-section'
import { ParliamentResourceCard, ParliamentResourceGrid, ParliamentResourceGridItem } from '@/features/parliament/components/parliament-resource-card'
import { VoteChamberVoteCard } from '@/features/parliament/components/vote-chamber-vote-card'
import { hubChamberVotesSearch } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentFreshness, useParliamentHub, useParliamentVotes } from '@/features/parliament/hooks/use-parliament-data'
import { formatSyncDate, getChamberLabel, toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import { formatParliamentVoteDay } from '@/features/parliament/lib/freshness-format'
import {
  parliamentHeaderDescriptionClassName,
  parliamentHeaderHeroClassName,
  parliamentHeaderMetaClassName,
  parliamentHeaderStatClassName,
  parliamentHeaderStatLabelClassName,
  parliamentHeaderStatValueClassName,
  parliamentHeaderTitleClassName,
  parliamentHeaderTitleLineClassName,
  parliamentHeaderTitleStyle,
} from '@/features/parliament/lib/header-theme'
import { PARLIAMENT_CHAMBER_LABEL_CLASS_NAMES, parliamentHubLinkClassName } from '@/features/parliament/lib/hub-theme'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { BLANK_IMAGE_SRC, WIDE_SCREEN_ART_MEDIA } from '@/lib/wide-screen-art'
import { SectionBar, WayBackLine } from './navigation.elements'
import { ProtoLink, Reroute, SECTIONS, voteKey, type NavModel } from './navigation.state'

/**
 * The main page in Parliament's own skin (owner, 21 Nov: the skin stays, as named tokens). The head is today's
 * (`parliament-shell.tsx`), kept on this page only, with the site's way-home line above the title. What changes is
 * what follows it:
 *
 *   A, C  today's six "Resurse parlamentare" cards are the way into the sections; the tab bar is gone.
 *   B     the bar stays, pinned, and the cards (which repeat it) are gone.
 *
 * Then one band (the latest votes per chamber) as the first of the page's data.
 */

function ChamberVotes({ chamber }: { readonly chamber: 'camera' | 'senat' }) {
  const { data, isLoading, isError } = useParliamentVotes(hubChamberVotesSearch(chamber))
  return (
    <div className="min-w-0">
      <h3 className={cn('text-xs font-black uppercase tracking-wide', PARLIAMENT_CHAMBER_LABEL_CLASS_NAMES[chamber])}>{getChamberLabel(chamber)}</h3>
      <div className="mt-3 flex flex-col gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-32 w-full rounded-none" />)
        ) : isError || !data ? (
          <p className="text-sm text-parliament-muted">Voturile nu au putut fi încărcate.</p>
        ) : data.votes.length === 0 ? (
          <p className="text-sm text-parliament-muted">Nu există voturi recente pentru {getChamberLabel(chamber)}.</p>
        ) : (
          data.votes.map((vote) => (
            <Reroute key={vote.voteId} to={{ screen: 'vot', vote: voteKey(toVoteDetailChamberParam(vote.chamber), vote.voteId) }}>
              <VoteChamberVoteCard vote={vote} className="w-full" />
            </Reroute>
          ))
        )}
      </div>
    </div>
  )
}

export function MainPageSkin({ model }: { readonly model: NavModel }) {
  const hub = useParliamentHub()
  const freshness = useParliamentFreshness()
  const legislatureLabel = hub.data?.legislature.label ?? 'Legislatura curentă'
  const lastLoaded = freshness.data?.lastLoadedAt
  const latestVote = formatParliamentVoteDay(freshness.data?.latestVoteDate)

  return (
    <div className="min-w-0 bg-parliament-page [font-feature-settings:'ss03']">
      <header className={cn('bg-parliament-page', model === 'b' ? null : 'border-b-2 border-parliament-border-strong')}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className={cn(parliamentHeaderHeroClassName, 'relative overflow-hidden xl:min-h-[30rem]')}>
            <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[74%] items-end justify-end xl:flex" aria-hidden="true">
              <picture className="contents">
                <source media={WIDE_SCREEN_ART_MEDIA} srcSet={`${parliamentHeader768} 768w, ${parliamentHeader1280} 1280w`} sizes="74vw" />
                <img src={BLANK_IMAGE_SRC} width={1280} height={687} alt="" decoding="async" draggable={false} className="h-full w-full object-contain object-right-bottom" />
              </picture>
            </div>
            <div className="relative z-10 min-w-0 xl:max-w-[48%]">
              <WayBackLine look="skin" />
              <h1 className={cn(parliamentHeaderTitleClassName, 'mt-5')} style={parliamentHeaderTitleStyle}>
                <span className={parliamentHeaderTitleLineClassName}>Parlamentul</span>
                <span className={parliamentHeaderTitleLineClassName}>României</span>
              </h1>
              <p className={cn(parliamentHeaderDescriptionClassName, 'mt-6 sm:mt-8')}>
                Parlamentul României este format din Camera Deputaților și Senat. Cele două camere adoptă legi, controlează activitatea Guvernului și dezbat
                deciziile importante pentru țară.
              </p>
              <p className={cn(parliamentHeaderMetaClassName, 'mt-4')}>
                {legislatureLabel}
                {lastLoaded ? ` · Actualizat ${formatSyncDate(lastLoaded)}` : null}
                {latestVote ? ` · ultimul vot înregistrat: ${latestVote}` : null}
              </p>
              <div className="mt-8 flex min-h-11 flex-wrap gap-3">
                {hub.data ? (
                  <>
                    <div className={parliamentHeaderStatClassName}>
                      <span className={parliamentHeaderStatValueClassName}>{hub.data.memberCountByChamber.camera}</span>
                      <span className={parliamentHeaderStatLabelClassName}>deputați</span>
                    </div>
                    <div className={parliamentHeaderStatClassName}>
                      <span className={parliamentHeaderStatValueClassName}>{hub.data.memberCountByChamber.senat}</span>
                      <span className={parliamentHeaderStatLabelClassName}>senatori</span>
                    </div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </header>

      {model === 'b' ? <SectionBar look="skin" /> : null}

      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-8 sm:px-6 lg:px-8">
        {model === 'b' ? null : (
          <ParliamentHubSection id="proto-skin-sections" title="Secțiunile Parlamentului" bodyClassName="p-0">
            <ParliamentResourceGrid>
              {SECTIONS.map((section) => (
                <ParliamentResourceGridItem key={section.id}>
                  <Reroute to={{ screen: 'sectiune', section: section.id }} className="flex w-full">
                    {/* Today's card; its own link is replaced by the wrapper so the click stays in the prototype. */}
                    <ParliamentResourceCard title={section.title} description={section.description} icon={section.icon} link={{ to: '/parlament' }} />
                  </Reroute>
                </ParliamentResourceGridItem>
              ))}
            </ParliamentResourceGrid>
          </ParliamentHubSection>
        )}

        <ParliamentHubSection
          id="proto-skin-votes"
          title="Voturi"
          description="Ultimele patru voturi din fiecare cameră."
          action={
            <ProtoLink to={{ screen: 'sectiune', section: 'voturi' }} className={parliamentHubLinkClassName}>
              Vezi toate voturile
            </ProtoLink>
          }
          bodyClassName="grid gap-8 p-5 sm:p-6 lg:grid-cols-2"
        >
          <ChamberVotes chamber="camera" />
          <ChamberVotes chamber="senat" />
        </ParliamentHubSection>
      </div>
    </div>
  )
}
