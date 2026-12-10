import type { ReactNode } from 'react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { useParliamentAgendas, useParliamentFreshness, useParliamentHub } from '@/features/parliament/hooks/use-parliament-data'
import { agendaSpan, formatAgendaDayRange } from '@/features/parliament/lib/agenda-format'
import { formatSyncDate } from '@/features/parliament/lib/formatting'
import { formatParliamentVoteDay } from '@/features/parliament/lib/freshness-format'
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from '@/features/parliament/lib/group-colors'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { ParliamentGroup } from '@/schemas/parliament'
import { WayBackLine } from './navigation.elements'
import { ProtoLink, type NavSection } from './navigation.state'

/**
 * One head for every Parliament section page (owner, 9 December 2026): a presentation layer of constant height, so
 * the bar under it sits at the same place on all seven tabs and nothing moves when the tab changes.
 *
 * The height is reserved in CSS, never measured by script: fixed from `lg`, and below that every line that could
 * wrap differently from one tab to the next reserves its room. Facts load into a box of fixed size.
 *
 *   common       the same Parliament head on all seven tabs; a list's own title is its `h1` under the bar
 *   per-section  the title, the sentence and the facts change with the tab, in the same box
 */

export type HeadMode = 'common' | 'per-section'

const PARLIAMENT_SENTENCE = 'Cum votează deputații și senatorii, ce proiecte de lege dezbat și ce spun în plen, din datele publice ale celor două camere.'

type Fact = { readonly key: string; readonly label: string; readonly value: ReactNode; readonly strip?: readonly ParliamentGroup[] }

/** The proportion of a chamber's seats per group, as a thin strip under the seat count. */
function SeatStrip({ groups }: { readonly groups: readonly ParliamentGroup[] }) {
  const seats = groups.reduce((sum, group) => sum + group.memberCount, 0)
  if (seats === 0) return null
  return (
    <span className="mt-2 flex h-1.5 w-28 gap-px" aria-hidden="true">
      {[...groups]
        .sort((left, right) => right.memberCount - left.memberCount)
        .map((group) => (
          <span key={group.groupId} style={{ width: `${(group.memberCount / seats) * 100}%`, backgroundColor: group.color ?? PARLIAMENT_GROUP_FALLBACK_COLOR }} />
        ))}
    </span>
  )
}

/** The facts of a head: a box of one size whatever it holds, also while it loads and when it holds nothing. */
function FactsBox({ facts, pending }: { readonly facts: readonly Fact[]; readonly pending: boolean }) {
  return (
    <dl className="hidden h-[5.5rem] grid-flow-col auto-cols-max items-start gap-x-10 lg:grid" data-head-facts>
      {pending
        ? [0, 1, 2].map((cell) => (
            <div key={cell} aria-hidden="true">
              <div className="h-3 w-20 animate-pulse rounded-sm bg-muted/60" />
              <div className="mt-2 h-7 w-16 animate-pulse rounded-sm bg-muted/60" />
            </div>
          ))
        : facts.map((fact) => (
            <div key={fact.key} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              <dd className="mt-1 whitespace-nowrap text-2xl font-semibold leading-8 tracking-tight tabular-nums text-foreground">{fact.value}</dd>
              {fact.strip ? <SeatStrip groups={fact.strip} /> : null}
            </div>
          ))}
    </dl>
  )
}

function useSeatFacts(withStrips: boolean): { readonly facts: readonly Fact[]; readonly pending: boolean } {
  const hub = useParliamentHub()
  const data = hub.data
  if (!data) return { facts: [], pending: hub.isLoading }
  const chamber = (key: 'camera' | 'senat', label: string): Fact => ({
    key,
    label,
    value: data.memberCountByChamber[key],
    ...(withStrips ? { strip: data.groups.filter((group) => group.chamber === key) } : {}),
  })
  return { facts: [chamber('camera', 'Deputați'), chamber('senat', 'Senatori')], pending: false }
}

function useLatestVoteFact(): { readonly fact: Fact | null; readonly pending: boolean } {
  const freshness = useParliamentFreshness()
  const day = formatParliamentVoteDay(freshness.data?.latestVoteDate)
  return { fact: day ? { key: 'ultimul-vot', label: 'Ultimul vot înregistrat', value: day } : null, pending: freshness.isLoading }
}

/** Parliament as a whole: the seats of each chamber and the day of the last recorded vote. */
function ParliamentFacts() {
  const seats = useSeatFacts(false)
  const vote = useLatestVoteFact()
  return <FactsBox facts={[...seats.facts, ...(vote.fact ? [vote.fact] : [])]} pending={seats.pending || vote.pending} />
}

function VotesFacts() {
  const vote = useLatestVoteFact()
  return <FactsBox facts={vote.fact ? [vote.fact] : []} pending={vote.pending} />
}

function MembersFacts() {
  const seats = useSeatFacts(true)
  return <FactsBox facts={seats.facts} pending={seats.pending} />
}

/** The latest order of the day: the same first page its list reads. */
function AgendaFacts() {
  const { data, isLoading } = useParliamentAgendas(1)
  const latest = data?.agendas[0]
  if (!latest) return <FactsBox facts={[]} pending={isLoading} />
  const span = agendaSpan(latest.sittings)
  return (
    <FactsBox
      pending={false}
      facts={[
        { key: 'zile', label: 'Cea mai recentă', value: formatAgendaDayRange(span.from, span.to) ?? 'fără dată publicată' },
        { key: 'puncte', label: 'Puncte', value: latest.itemCount },
        ...(latest.namedBillCount > 0 ? [{ key: 'proiecte', label: 'Proiecte', value: latest.namedBillCount }] : []),
      ]}
    />
  )
}

/**
 * A section's own facts, where one small read gives honest ones. Bills, stenograms and committees have none: the
 * bills' total is an estimate past 10,000, the committees' list is read in many pages, and no read sums stenograms.
 */
function SectionFacts({ section }: { readonly section: NavSection | undefined }) {
  if (!section) return <ParliamentFacts />
  if (section.id === 'voturi') return <VotesFacts />
  if (section.id === 'grupuri') return <MembersFacts />
  if (section.id === 'agenda') return <AgendaFacts />
  return <FactsBox facts={[]} pending={false} />
}

const TITLE_CLASS = 'mt-4 text-[2rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-foreground sm:text-[2.5rem] lg:whitespace-nowrap'

export function StableHead({ mode, section, latticeId }: { readonly mode: HeadMode; readonly section: NavSection | undefined; readonly latticeId: string }) {
  const freshness = useParliamentFreshness()
  const lastLoaded = freshness.data?.lastLoadedAt
  const perSection = mode === 'per-section' && section !== undefined
  const title = perSection ? section.title : 'Parlamentul României'
  // The page's `h1` is the head's title, except on a list under the common head: there the list's title is.
  const titleIsPageTitle = mode === 'per-section' || section === undefined

  return (
    <section className="relative border-b" data-stable-head>
      <TwoLayerLattice idPrefix={latticeId} />
      <RuledFrame marker="hero" className="py-6 sm:py-8 lg:h-[17rem] lg:py-9">
        <CornerTicks />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="min-w-0 lg:col-span-7">
            <WayBackLine look="hub" section={undefined} />
            {titleIsPageTitle ? (
              // Titles differ in length from tab to tab: below `lg` two lines are reserved, so the bar does not move.
              <h1 className={cn(TITLE_CLASS, mode === 'per-section' && 'max-lg:min-h-[2lh]')}>{title}</h1>
            ) : (
              <p className={TITLE_CLASS}>
                <ProtoLink to={{ screen: 'principal' }} keepScroll className="underline-offset-4 hover:underline">
                  {title}
                </ProtoLink>
              </p>
            )}
            <p className="mt-3 hidden max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:line-clamp-2 sm:min-h-[2lh] lg:text-lg">
              {perSection ? section.description : PARLIAMENT_SENTENCE}
            </p>
          </div>
          <div className="min-w-0 lg:col-span-5 lg:pt-9">
            <SectionFacts section={mode === 'per-section' ? section : undefined} />
          </div>
        </div>
        {/* The note's button sits beside the text, not in it: in the text it made the line it landed on taller, and it
            lands on another line once the date has loaded. */}
        <div className="mt-3 flex items-start gap-1 text-xs text-muted-foreground sm:text-sm lg:absolute lg:inset-x-8 lg:bottom-5 lg:mt-0">
          <p className="line-clamp-2 min-h-[2lh] min-w-0 lg:line-clamp-1 lg:min-h-0">
            Surse: <span className="font-medium text-foreground">cdep.ro</span>, <span className="font-medium text-foreground">senat.ro</span>
            {lastLoaded ? `, date încărcate la ${formatSyncDate(lastLoaded)}` : null}
          </p>
          <span className="shrink-0">
            <HubInfoNote label="Despre actualitatea datelor">
              Data de mai sus este a ultimei încărcări a tabelelor Parlamentului. Nu toate sursele sunt la fel de recente: fiecare secțiune își arată propriile date.
            </HubInfoNote>
          </span>
        </div>
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}
