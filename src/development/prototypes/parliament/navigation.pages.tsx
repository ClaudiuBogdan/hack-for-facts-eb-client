import { useState, type ReactNode } from 'react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Skeleton } from '@/components/ui/skeleton'
import { ParliamentDebouncedSearchInput } from '@/features/parliament/components/parliament-debounced-search-input'
import { VoteDetailBreadcrumb } from '@/features/parliament/components/vote-detail-breadcrumb'
import { VoteDetailHero } from '@/features/parliament/components/vote-detail-hero'
import { VoteListRowCard } from '@/features/parliament/components/vote-list-row-card'
import { hubChamberVotesSearch } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentVoteDetail, useParliamentVotes } from '@/features/parliament/hooks/use-parliament-data'
import { formatVoteDayLong, toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import { parliamentListIntroClassName } from '@/features/parliament/lib/list-surface-theme'
import { voteDetailPageContainerClassName } from '@/features/parliament/lib/vote-detail-theme'
import { cn } from '@/lib/utils'
import { SectionBar, WayBackLine } from './navigation.elements'
import { parseVoteKey, Reroute, sectionById, voteKey, type NavLook, type NavModel, type NavSection } from './navigation.state'

/** A part of today's page that this prototype does not redraw: said plainly, with the way to today's page. */
export function KeptAsToday({ look, children, href }: { readonly look: NavLook; readonly children: ReactNode; readonly href?: string }) {
  return (
    <div className={cn('border border-dashed p-5 text-sm', look === 'hub' ? 'border-border text-muted-foreground' : 'border-parliament-border text-parliament-muted')}>
      <p>{children}</p>
      {href ? (
        <a href={href} className={cn('mt-2 inline-flex min-h-11 items-center font-medium underline underline-offset-4', look === 'hub' ? 'text-foreground' : 'text-parliament-link')}>
          Deschide pagina de azi<span aria-hidden="true">&nbsp;→</span>
        </a>
      ) : null}
    </div>
  )
}

/** The votes list as it is today: the first page of twenty rows, the title search wired to the same read. */
export function VotesList({ look }: { readonly look: NavLook }) {
  const [q, setQ] = useState<string | undefined>(undefined)
  const { data, isLoading, isError } = useParliamentVotes({ page: 1, pageSize: 20, ...(q ? { q } : {}) })
  return (
    <div className="space-y-6">
      <ParliamentDebouncedSearchInput
        inputId="proto-votes-q"
        ariaLabel="Caută după titlu sau număr divizare"
        placeholder="Caută după titlu sau număr divizare…"
        value={q}
        onCommit={setQ}
        className="max-w-xl"
      />
      {isLoading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Se încarcă voturile">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-28 w-full rounded-none" />
          ))}
        </div>
      ) : isError || !data ? (
        <KeptAsToday look={look}>Voturile nu au putut fi încărcate. O eroare de citire nu înseamnă că nu există voturi.</KeptAsToday>
      ) : data.votes.length === 0 ? (
        <KeptAsToday look={look}>Niciun vot nu se potrivește căutării.</KeptAsToday>
      ) : (
        <div className="space-y-4">
          {data.votes.map((vote) => (
            <Reroute key={vote.voteId} to={{ screen: 'vot', vote: voteKey(toVoteDetailChamberParam(vote.chamber), vote.voteId) }}>
              <VoteListRowCard vote={vote} showChamber />
            </Reroute>
          ))}
        </div>
      )}
      <KeptAsToday look={look} href="/parlament?tab=voturi">
        Prototipul arată primele 20 de voturi și căutarea după titlu. Filtrele, ordonarea și paginile următoare rămân cele de azi.
      </KeptAsToday>
    </div>
  )
}

/** A section page: the navigating element, then the section's own title as the page's `h1`, then its content. */
export function SectionPage({ model, look, section }: { readonly model: NavModel; readonly look: NavLook; readonly section: NavSection }) {
  const body = (
    <>
      {model === 'b' ? null : <WayBackLine look={look} section={section} menu={model === 'c'} />}
      <h1
        className={cn(
          model === 'b' ? null : 'mt-5',
          look === 'hub'
            ? 'text-[clamp(1.9rem,6vw+0.5rem,2.5rem)] font-extrabold leading-[1.02] tracking-[-0.035em] text-foreground sm:text-5xl'
            : 'text-3xl font-black leading-tight tracking-tight text-parliament-frame-fg sm:text-5xl',
        )}
      >
        {section.title}
      </h1>
      <p className={look === 'hub' ? 'mt-4 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg' : parliamentListIntroClassName}>{section.description}</p>
      <div className="mt-8">
        {section.id === 'voturi' ? (
          <VotesList look={look} />
        ) : (
          <KeptAsToday look={look} href={section.today}>
            Conținutul acestei secțiuni rămâne cel de azi; prototipul arată doar cum se ajunge aici și cum se pleacă de aici.
          </KeptAsToday>
        )}
      </div>
    </>
  )
  return (
    <div className={cn("min-h-[70vh] min-w-0 [font-feature-settings:'ss03']", look === 'hub' ? 'bg-background' : 'bg-parliament-page')}>
      {model === 'b' ? <SectionBar look={look} current={section} /> : null}
      {look === 'hub' ? <RuledFrame className="py-8 sm:py-12">{body}</RuledFrame> : <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{body}</div>}
    </div>
  )
}

/**
 * The top of a record page (one vote), which keeps its design: its coloured head is today's. Models A and C put
 * the way-back line above it, in place of today's breadcrumb band; model B adds the bar above today's band.
 */
export function RecordPage({ model, look, vote }: { readonly model: NavModel; readonly look: NavLook; readonly vote: string | undefined }) {
  const section = sectionById('voturi')
  const chosen = parseVoteKey(vote)
  // No row was clicked (the screen was opened from the prototype's switch): the latest vote of the Chamber.
  const latest = useParliamentVotes(hubChamberVotesSearch('camera'))
  const fallback = latest.data?.votes[0]
  const chamber = chosen?.chamber ?? (fallback ? toVoteDetailChamberParam(fallback.chamber) : 'camera')
  const voteId = chosen?.voteId ?? fallback?.voteId ?? ''
  const detail = useParliamentVoteDetail(chamber, voteId)

  const divisionLabel = detail.data ? (detail.data.divisionNumber !== undefined ? `Divizare ${String(detail.data.divisionNumber)}` : detail.data.heldAt ? `Vot din ${formatVoteDayLong(detail.data.heldAt)}` : 'Vot') : 'Vot'

  return (
    <div className={cn("min-h-[70vh] min-w-0 [font-feature-settings:'ss03']", look === 'hub' ? 'bg-background' : 'bg-parliament-page')}>
      {model === 'b' ? (
        <>
          {/* Not pinned here: the vote's own head pins itself at the top from `lg`, and two pinned bars would collide. */}
          <SectionBar look={look} current={section} sticky={false} />
          {/* Today's band: "Parlament" leads to the main page, the two "Voturi" links to the votes section. */}
          <Reroute to={(href) => (href.includes('tab=prezentare') ? { screen: 'principal' } : { screen: 'sectiune', section: 'voturi' })}>
            <VoteDetailBreadcrumb chamber={detail.data?.chamber ?? chamber} divisionLabel={detail.data ? divisionLabel : undefined} />
          </Reroute>
        </>
      ) : (
        <div className={cn('border-b', look === 'hub' ? 'bg-background' : 'border-parliament-border bg-parliament-page')}>
          <div className={cn(voteDetailPageContainerClassName, 'py-3')}>
            <WayBackLine look={look} section={section} record={divisionLabel} menu={model === 'c'} />
          </div>
        </div>
      )}
      {detail.data ? (
        <VoteDetailHero detail={detail.data} />
      ) : detail.isError || (!detail.isLoading && voteId !== '' && detail.data === null) ? (
        <div className={cn(voteDetailPageContainerClassName, 'py-8')}>
          <KeptAsToday look={look}>Votul nu a putut fi încărcat.</KeptAsToday>
        </div>
      ) : (
        <Skeleton className="h-64 w-full rounded-none" aria-busy="true" aria-label="Se încarcă votul" />
      )}
      <div className={cn(voteDetailPageContainerClassName, 'py-8')}>
        <KeptAsToday look={look} href={voteId ? `/parlament/voturi/${chamber}/${encodeURIComponent(voteId)}` : undefined}>
          Restul paginii votului (voturile pe grupuri, votul fiecărui parlamentar, proiectele legate) rămâne cel de azi.
        </KeptAsToday>
      </div>
    </div>
  )
}
