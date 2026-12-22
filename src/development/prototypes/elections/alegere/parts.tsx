import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { ArrowLeft, ArrowRight, Vote } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { DeferredLandingSearch } from '@/features/landing/components/search/deferred-landing-search'
import { useAnalyticsFormat } from '@/features/elections/analytics/lib/analytics-format'
import { lineLabel } from '@/features/elections/analytics/lib/lines'
import { HATCH } from '@/features/elections/analytics/lib/map-shades'
import { dayDate, specOf } from '@/features/elections/analytics/lib/turnout-days'
import { useTurnoutDays } from '@/features/elections/analytics/hooks/use-elections-analytics'
import { eventName, familyLabel, formatIsoDate, contestPlaceLabel, officeLabel } from '@/features/elections/catalog/elections-catalog-text'
import { useElectionContests } from '@/features/elections/hooks/use-elections-catalog'
import { ballotDaysOf } from '@/features/elections/lib/election-days'
import { electionsHrefOf } from '@/features/elections/front-door/lib/front-door'
import { ballotName, placeName } from '@/features/elections/analytics/lib/display-name'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import { useContestNotes } from '@/features/elections/catalog/contest-figures'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { ElectionContest, ElectionEvent } from '@/schemas/elections-catalog'
import { WayHome } from '../pagini/parts'
import { strengths } from './charts'
import { decisiveView, lastOf, lineFor, paintOf, partOf, type Contender, type Edition, type View } from './data'

export const PAGE = "relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']"
export const DEFAULT_ELECTION = 'ro:presidential:1996'

// ───────────────────────────────────────────────────────────── the address ──

export function useChoice() {
  const search = useSearch({ strict: false }) as Readonly<Record<string, unknown>>
  const navigate = useNavigate()
  const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)
  return {
    alegere: text(search.alegere) ?? DEFAULT_ELECTION,
    vedere: text(search.vedere),
    judet: text(search.judet),
    set: (next: { vedere?: string; judet?: string }) => void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...next })) as never, resetScroll: false, replace: true }),
  }
}

export function ElectionLink({ eventKey, className, children, label, current }: { readonly eventKey: string; readonly className?: string; readonly children: ReactNode; readonly label?: string; readonly current?: boolean }) {
  return (
    <Link
      to="/development/$"
      params={{ _splat: 'elections/alegere' }}
      search={((previous: Record<string, unknown>) => ({ v: previous.v, alegere: eventKey })) as never}
      className={className}
      aria-label={label}
      aria-current={current ? 'page' : undefined}
      resetScroll={false}
    >
      {children}
    </Link>
  )
}

export function ContestLink({ contestKey, className, children }: { readonly contestKey: string; readonly className?: string; readonly children: ReactNode }) {
  return (
    <Link to="/development/$" params={{ _splat: 'elections/cursa' }} search={{ v: 'cursa', cursa: contestKey } as never} className={className}>
      {children}
    </Link>
  )
}

/** Prototype only: the cases a design has to survive, thin ones included. */
const CASES: readonly (readonly [string, string])[] = [
  ['ro:presidential:1996', 'Președinte 1996 (fără județe)'],
  ['ro:presidential:2025', 'Președinte 2025'],
  ['ro:presidential:2024', 'Președinte 2024 (anulat)'],
  ['ro:parliamentary:2024', 'Parlamentare 2024'],
  ['ro:parliamentary:1996', 'Parlamentare 1996 (doar voturi)'],
  ['ro:parliamentary:1990', 'Parlamentare 1990 (doar mandate)'],
  ['ro:local:2024', 'Locale 2024'],
  ['ro:local:2016', 'Locale 2016'],
  ['ro:local:2025', 'Locale parțiale 2025'],
  ['ro:european:2024', 'Europarlamentare 2024'],
  ['ro:referendum:2019', 'Referendum 2019'],
  ['ro:referendum:2026:2026-06-14', 'Referendum local 2026'],
]

export function CaseBar({ current }: { readonly current: string }) {
  return (
    <nav aria-label="Cazuri de probă" className="border-b bg-muted/40 text-xs">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2 sm:px-8">
        <span className="text-muted-foreground">Prototip, date reale. Cazuri:</span>
        {CASES.map(([key, name]) => (
          <ElectionLink key={key} eventKey={key} current={key === current} className={cn('py-1 underline-offset-4 hover:underline', key === current ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
            {name}
          </ElectionLink>
        ))}
      </div>
    </nav>
  )
}

// ───────────────────────────────────────────────────────────── words ──

export function useDate() {
  const { i18n } = useLingui()
  return (iso: string) => formatIsoDate(i18n.locale, iso)
}

export function Trail({ event }: { readonly event: ElectionEvent }) {
  const { i18n } = useLingui()
  return <WayHome trail={[{ label: t`Alegeri`, href: '/alegeri' }, { label: familyLabel(i18n, event.family) }]} />
}

export function useEventName(event: ElectionEvent): string {
  const { i18n } = useLingui()
  // The date has its own line under the title.
  const name = eventName(i18n, event).split(' · ')[0] ?? ''
  if (event.family === 'local' && ballotDaysOf(event)[0]?.kind === 'partial') return t`Alegeri locale parțiale ${event.year}`
  if (event.family !== 'referendum') return name
  return isLocalReferendum(event) ? t`Referendum local ${event.year}` : `${name} ${event.year}`
}

/** The two referendums the platform holds that one place voted on: the Capital's in 2024 and Sânger's in 2026. */
const LOCAL_REFERENDUMS: ReadonlySet<string> = new Set(['ro:referendum:2024', 'ro:referendum:2026:2026-06-14'])
export const isLocalReferendum = (event: Pick<ElectionEvent, 'eventKey'>) => LOCAL_REFERENDUMS.has(event.eventKey)

const VALIDITY = { valid_binding: () => t`Referendumul a fost validat.`, valid_consultative: () => t`Referendumul a fost validat; a fost consultativ.`, quorum_not_met: () => t`Referendumul nu a fost validat: prezența a fost sub prag.` }

/** What happened, in one or two sentences computed from the figures: „most votes", never „winner" or „elected". */
export function useAnswer(event: ElectionEvent, views: readonly View[], brief = false): string | null {
  const format = useAnalyticsFormat()
  const view = decisiveView(event, views)
  const first = view?.rows[0]
  const second = view?.rows[1]
  if (!view || !first) return null
  const share = first.share === null ? null : format.pct(first.share, 2)
  if (event.family === 'referendum') {
    const validity = view.day.referendumValidity ? VALIDITY[view.day.referendumValidity]() : ''
    return [views.length > 1 ? t`${views.length} întrebări în aceeași zi.` : share && !brief ? t`${first.name}: ${share} din voturile valabile.` : '', validity].filter(Boolean).join(' ')
  }
  if (view.day.status === 'annulled') return share ? t`Turul 1 a fost anulat. La numărătoarea de dinaintea anulării, ${first.name} avea cele mai multe voturi: ${share}.` : t`Alegerile au fost anulate.`
  if (event.family === 'presidential') {
    if (!share || !second || second.share === null) return null
    if (brief && views.length > 1) return t`${first.name} a primit cele mai multe voturi în turul 2.`
    return views.length > 1
      ? t`${first.name} a primit cele mai multe voturi în turul 2: ${share}, față de ${format.pct(second.share, 2)} pentru ${second.name}.`
      : t`${first.name} a primit cele mai multe voturi din primul tur: ${share}.`
  }
  if (view.office === 'mayor' && brief) return t`${first.name} a câștigat cele mai multe primării.`
  if (view.office === 'mayor') return t`${first.name} a câștigat cele mai multe primării: ${format.n(first.seats ?? 0)}, față de ${format.n(second?.seats ?? 0)} pentru ${second?.name ?? '—'}.`
  if (view.measure === 'seats') return t`${first.name} a primit cele mai multe mandate la Cameră: ${format.n(first.seats ?? 0)}. Voturile pe partide nu sunt în date.`
  const senate = views.find((item) => item.office === 'senate')?.rows[0]
  if (senate && senate.share !== null) return t`${first.name} a primit cele mai multe voturi la Cameră (${share ?? '—'})${senate.name === first.name ? t` și la Senat (${format.pct(senate.share, 2)})` : t`, iar ${senate.name} la Senat (${format.pct(senate.share, 2)})`}.`
  return share ? t`${first.name} a primit cele mai multe voturi: ${share}.` : null
}

/** What to know before trusting a view's figures: today's notes, behind the same one marker. */
export function ViewNotes({ view }: { readonly view: View }) {
  const { i18n } = useLingui()
  const national = view.contestKey === undefined && view.office !== 'president' && view.office !== 'european_parliament'
  const notes = useContestNotes(i18n, { status: view.day.status, office: view.office }, view.result, national ? 'office' : 'contest')
  const own = view.edition ? [t`Primăriile sunt numărate din voturi sau din mandatele declarate, cu tot cu turul doi și alegerile repetate; totalul publicat de sursă poate diferi cu câteva.`] : []
  return <CaveatsMarker notes={[...own, ...notes]} />
}

export type Figure = { readonly key: string; readonly value: string; readonly label: string }

export function useFigures(event: ElectionEvent, views: readonly View[]): readonly Figure[] {
  const format = useAnalyticsFormat()
  const millions = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const big = (value: number) => (value >= 1_000_000 ? t`${millions.format(value / 1_000_000)} mil.` : format.n(value))
  const view = decisiveView(event, views)
  if (!view) return []
  const voted = view.voted === null ? [] : [{ key: 'voted', value: big(view.voted), label: views.length > 1 && event.family === 'presidential' ? t`au votat în turul 2` : t`au votat` }]
  const seats = (item: View | undefined) => (item ? item.rows.reduce((sum, row) => sum + (row.seats ?? 0), 0) : 0)
  if (event.family === 'presidential') {
    const before = views.length > 1 ? (views[0]?.voted ?? null) : null
    return [...(before !== null ? [{ key: 'r1', value: big(before), label: t`au votat în turul 1` }] : []), ...voted, { key: 'n', value: String(views[0]?.rows.length ?? 0), label: t`candidați în turul 1` }]
  }
  if (event.family === 'parliamentary' || event.family === 'european') {
    const chambers = views.filter((item) => seats(item) > 0).map((item) => ({ key: item.key, value: format.n(seats(item)), label: item.office === 'chamber' ? t`mandate la Cameră` : item.office === 'senate' ? t`mandate la Senat` : t`mandate` }))
    return [...voted, ...chambers, ...(chambers.length < 2 ? [{ key: 'lists', value: String(view.rows.length), label: t`liste și candidați` }] : [])]
  }
  if (event.family === 'local') return [{ key: 'm', value: format.n(seats(view)), label: t`primării cu rezultat` }, ...views.slice(1).flatMap((item) => (item.voted === null ? [] : [{ key: item.key, value: big(item.voted), label: t`au votat la ${item.label.toLocaleLowerCase('ro')}` }])).slice(0, 1)]
  return [...voted, ...(view.registered !== null ? [{ key: 'reg', value: big(view.registered), label: t`înscriși pe liste` }] : [])]
}

export function Figures({ figures, className }: { readonly figures: readonly Figure[]; readonly className?: string }) {
  if (figures.length === 0) return null
  return (
    <dl className={cn('grid border-y', figures.length === 3 ? 'grid-cols-3' : 'grid-cols-2', className)}>
      {figures.map((figure, index) => (
        <div key={figure.key} className={cn('flex flex-col px-3 py-3 first:pl-0 sm:px-4', index > 0 && 'border-l')}>
          <dt className="order-2 mt-1 text-xs leading-snug text-muted-foreground sm:text-sm">{figure.label}</dt>
          <dd className="order-1 text-xl font-semibold tabular-nums tracking-tight text-foreground sm:text-3xl">{figure.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// ───────────────────────────────────────────────────────────── bands ──

export function Band({ id, title, lede, aside, children }: { readonly id: string; readonly title: ReactNode; readonly lede?: ReactNode; readonly aside?: ReactNode; readonly children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titlu`} className="border-b">
      <RuledFrame className="py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <h2 id={`${id}-titlu`} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h2>
            {lede ? <p className="mt-2 max-w-[60ch] text-base text-muted-foreground">{lede}</p> : null}
          </div>
          {aside}
        </div>
        <div className="mt-8">{children}</div>
      </RuledFrame>
    </section>
  )
}

export const Pending = ({ className }: { readonly className?: string }) => <div className={cn('h-64 w-full animate-pulse bg-muted/40', className)} aria-hidden="true" />

export function Failed({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <p role="alert" className="text-sm text-muted-foreground">
      {t`Rezultatele nu s-au încărcat.`}{' '}
      <button type="button" onClick={onRetry} className="font-medium text-foreground underline underline-offset-4">
        {t`Încearcă din nou`}
      </button>
    </p>
  )
}

export const shortName = (row: Contender): string => (row.party ? (lastOf(row.name.split(' ')) ?? row.name) : row.name)

/** The editions as columns: who came first and how much they took. The page's way to the other years. */
/** What the editions compare, said once over them. */
function useEditionsCaption(event: ElectionEvent): string {
  if (event.family === 'presidential') return t`Cine a avut cele mai multe voturi în ultimul tur, la fiecare alegere`
  if (event.family === 'local') return t`Cine a câștigat cele mai multe primării, la fiecare alegere`
  if (event.family === 'referendum') return t`Răspunsul la fiecare referendum, la prima întrebare`
  return event.family === 'parliamentary' ? t`Cine a avut cele mai multe voturi la Cameră, la fiecare alegere` : t`Cine a avut cele mai multe voturi, la fiecare alegere`
}

export function EditionStrip({ event, editions, current }: { readonly event: ElectionEvent; readonly editions: readonly Edition[]; readonly current: string }) {
  const caption = useEditionsCaption(event)
  const format = useAnalyticsFormat()
  const strip = useRef<HTMLUListElement>(null)
  // On a phone the strip opens on the year being read, not on 1990.
  useEffect(() => {
    const list = strip.current
    const here = list?.querySelector<HTMLElement>('[aria-current="page"]')
    if (list && here) list.scrollLeft = here.offsetLeft - list.offsetLeft - (list.clientWidth - here.offsetWidth) / 2
  }, [current, editions.length])
  if (editions.length < 2) return null
  const measured = editions.some((edition) => edition.pending || edition.rows.length > 0)
  // The tallest column is the largest share of the row, so the differences show.
  const tallest = Math.max(...editions.map((edition) => (edition.rows[0] ? partOf(edition.rows, edition.rows[0]) : 0)), 0.01)
  return (
    <nav aria-label={t`Celelalte ediții`} className="border-b bg-muted/20">
      <RuledFrame className="py-5">
        <p className="mb-3 text-xs text-muted-foreground">{caption}</p>
        <ul ref={strip} className="-mx-1.5 flex snap-x items-end gap-1 overflow-x-auto pb-1">
          {editions.map((edition) => {
            const first = edition.rows[0]
            const here = edition.eventKey === current
            const share = first ? partOf(edition.rows, first) : null
            return (
              <li key={edition.eventKey} className="min-w-[4.75rem] flex-1 snap-start">
                <ElectionLink eventKey={edition.eventKey} current={here} className={cn('group flex flex-col px-1.5 pb-2 pt-1 text-sm transition-colors hover:bg-muted/60', here && 'bg-background ring-1 ring-inset ring-foreground')}>
                  {measured ? (
                    <span className="flex h-14 items-end" aria-hidden="true">
                      {first && share !== null ? <span className={cn('w-full rounded-t-[3px]', edition.annulled ? HATCH : first.paint.swatch)} style={{ height: `${Math.max(8, (100 * share) / tallest)}%` }} /> : <span className={cn('w-full', edition.pending ? 'h-1/2 animate-pulse bg-muted' : 'h-px bg-border')} />}
                    </span>
                  ) : null}
                  <span className={cn('mt-1.5 tabular-nums', here ? 'font-semibold text-foreground' : 'text-foreground')}>{edition.year}</span>
                  <span className="truncate text-xs text-muted-foreground">{edition.annulled ? t`anulat` : first ? shortName(first) : edition.pending ? '…' : isLocalReferendum(edition) ? t`local` : t`rezultate`}</span>
                  {share !== null ? <span className="text-xs tabular-nums text-muted-foreground">{format.pct(share, 0)}</span> : null}
                </ElectionLink>
              </li>
            )
          })}
        </ul>
      </RuledFrame>
    </nav>
  )
}

/** The editions as rows, each split between its first contenders (direction B). */
export function EditionRows({ event, editions, current }: { readonly event: ElectionEvent; readonly editions: readonly Edition[]; readonly current: string }) {
  const format = useAnalyticsFormat()
  const missing = event.family === 'local' ? t`Rezultatul pe toată țara nu e în date` : event.family === 'referendum' ? t`Vezi întrebările și răspunsurile` : t`Voturile nu sunt în date`
  return (
    <ol className="divide-y border-y">
      {[...editions].reverse().map((edition) => {
        const shown = edition.rows.filter((row) => row.line !== 'other' || row.party || event.family === 'referendum').slice(0, 5)
        const strength = strengths(shown)
        const here = edition.eventKey === current
        return (
          <li key={edition.eventKey}>
            <ElectionLink eventKey={edition.eventKey} current={here} className={cn('grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 px-1 py-3 text-sm transition-colors hover:bg-muted/40 sm:grid-cols-[4rem_minmax(0,1fr)_14rem]', here && 'bg-muted/50')}>
              <span className={cn('tabular-nums text-foreground', here && 'font-semibold')}>{edition.year}</span>
              {shown.length ? (
                <span className="flex h-5 gap-[2px] bg-muted-foreground/20" aria-hidden="true">
                  {shown.map((row) => (
                    <span key={row.key} className={cn(row.paint.swatch, strength.get(row.key), edition.annulled && 'opacity-40')} style={{ width: `${100 * partOf(edition.rows, row)}%` }} />
                  ))}
                </span>
              ) : (
                <span className={cn('text-xs text-muted-foreground', edition.pending && 'h-5 animate-pulse bg-muted')}>{edition.pending ? null : isLocalReferendum(edition) ? t`Referendum local` : missing}</span>
              )}
              <span className="col-start-2 truncate text-xs text-muted-foreground sm:col-start-3 sm:text-right sm:text-sm">
                {edition.annulled ? t`anulat` : shown.slice(0, 2).map((row) => `${shortName(row)} ${format.pct(partOf(edition.rows, row), 0)}`).join(' · ')}
              </span>
            </ElectionLink>
          </li>
        )
      })}
    </ol>
  )
}

/** Two dated links at the foot, as on the sitting page. */
export function PrevNext({ editions, current }: { readonly editions: readonly Edition[]; readonly current: string }) {
  const at = editions.findIndex((edition) => edition.eventKey === current)
  const before = at > 0 ? editions[at - 1] : undefined
  const after = at >= 0 ? editions[at + 1] : undefined
  if (!before && !after) return null
  return (
    <RuledFrame className="py-6">
      <nav aria-label={t`Ediția anterioară și următoare`} className="flex justify-between gap-6 text-sm">
        {before ? (
          <ElectionLink eventKey={before.eventKey} className="group inline-flex min-h-11 items-center gap-1.5 font-medium hover:underline hover:underline-offset-4">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {before.year}
          </ElectionLink>
        ) : (
          <span />
        )}
        {after ? (
          <ElectionLink eventKey={after.eventKey} className="group inline-flex min-h-11 items-center gap-1.5 font-medium hover:underline hover:underline-offset-4">
            {after.year}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </ElectionLink>
        ) : null}
      </nav>
    </RuledFrame>
  )
}

/** How many voted, edition by edition, and what the ballots were. Counts only: no rate the API does not serve. */
export function Turnout({ event, view }: { readonly event: ElectionEvent; readonly view: View }) {
  const format = useAnalyticsFormat()
  const days = useTurnoutDays(event.family !== 'referendum' && event.family !== 'local')
  const series = (days.data ?? []).filter((day) => specOf(day.key).family === event.family && day.voted !== null)
  // One bar an election: the last round of its year.
  const byYear = new Map(series.map((day) => [dayDate(day.key).slice(0, 4), day] as const))
  const max = Math.max(...[...byYear.values()].map((day) => day.voted ?? 0), 1)
  const parts = [
    { key: 'valid', name: t`Voturi valabile`, value: view.valid, swatch: 'bg-primary' },
    { key: 'invalid', name: t`Voturi nule`, value: view.invalid, swatch: 'bg-amber-400' },
  ].filter((part): part is typeof part & { value: number } => part.value !== null)
  const whole = parts.reduce((sum, part) => sum + part.value, 0)
  const wide = days.isLoading || byYear.size > 1
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
      {days.isLoading ? <Pending className="lg:col-span-7" /> : null}
      {byYear.size > 1 ? (
        <div className="lg:col-span-7">
          <h3 className="mb-4 text-sm font-semibold">{event.family === 'presidential' ? t`Câți au votat în ultimul tur, pe ani` : t`Câți au votat, pe ani`}</h3>
          <ol className="space-y-1.5 text-sm">
            {[...byYear].map(([year, day]) => {
              const here = year === String(event.year)
              return (
                <li key={year} className="grid grid-cols-[3rem_minmax(0,1fr)_6rem] items-center gap-3">
                  <span className={cn('tabular-nums', here ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{year}</span>
                  <span className="h-4 bg-muted/50" aria-hidden="true">
                    <span className={cn('block h-full rounded-r-[3px]', here ? 'bg-primary' : 'bg-muted-foreground/30')} style={{ width: `${(100 * (day.voted ?? 0)) / max}%` }} />
                  </span>
                  <span className={cn('text-right tabular-nums', here ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{format.n(day.voted ?? 0)}</span>
                </li>
              )
            })}
          </ol>
        </div>
      ) : null}
      <div className={wide ? 'lg:col-span-5' : 'lg:col-span-8'}>
        <h3 className="mb-4 text-sm font-semibold">{t`Buletinele: ${view.label}`}</h3>
        {parts.length === 2 ? (
          <>
            <div className="flex h-5 w-full gap-[2px]" aria-hidden="true">
              {parts.map((part) => (
                <span key={part.key} className={part.swatch} style={{ width: `${(100 * part.value) / whole}%` }} />
              ))}
            </div>
            <ul className="mt-3 space-y-1.5 text-sm">
              {parts.map((part) => (
                <li key={part.key} className="flex items-center gap-2">
                  <span className={cn('size-2.5 rounded-[2px]', part.swatch)} aria-hidden="true" />
                  <span>{part.name}</span>
                  <span className="ml-auto tabular-nums text-muted-foreground">{format.n(part.value)}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
          {view.voted !== null ? (
            <div className="flex justify-between gap-4">
              <dt>{t`Au votat`}</dt>
              <dd className="tabular-nums text-muted-foreground">{format.n(view.voted)}</dd>
            </div>
          ) : null}
          {view.registered !== null ? (
            <div className="flex justify-between gap-4">
              <dt className="inline-flex items-center gap-1">
                {t`Înscriși pe liste`}
                <HubInfoNote>{t`Nu afișăm o rată a prezenței unde sursa nu o publică: listele și votanții pot număra persoane diferite, de exemplu alegătorii din străinătate sau de pe listele suplimentare.`}</HubInfoNote>
              </dt>
              <dd className="tabular-nums text-muted-foreground">{format.n(view.registered)}</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </div>
  )
}

/** The way to one's own place: the site's search, held to localities. */
export function PlaceSearch() {
  return <DeferredLandingSearch docTypes={['organization']} isUat fixedScope={{ label: t`Alegeri`, Icon: Vote }} placeholder={t`Localitatea ta…`} autoFocus={false} scrollToTopOnFocus={false} hrefOf={electionsHrefOf} />
}

/** Today's list of contests, with its filters and pages, stays one step away (drawn at promotion, linked here). */
export function AllContests({ event }: { readonly event: ElectionEvent }) {
  const format = useAnalyticsFormat()
  const days = ballotDaysOf(event)
  const total = days.flatMap((day) => day.offices).reduce((sum, office) => sum + office.contests, 0)
  if (total < 4) return null
  return (
    <RuledFrame className="flex flex-wrap items-center gap-x-6 gap-y-1 py-4 text-sm">
      <span className="text-muted-foreground">{t`${format.n(total)} scrutine în ${days.length > 1 ? t`${days.length} zile de vot` : t`aceeași zi`}`}</span>
      <a href={`/alegeri/${encodeURIComponent(event.eventKey)}#scrutine`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 sm:min-h-0">
        {t`Toate scrutinele, cu filtre`}
      </a>
    </RuledFrame>
  )
}

/** What the record is, for whoever cites it: closed until asked for. */
export function AboutData({ event }: { readonly event: ElectionEvent }) {
  const date = useDate()
  const days = ballotDaysOf(event)
  const contests = days.flatMap((day) => day.offices).reduce((sum, office) => sum + office.contests, 0)
  return (
    <section className="border-b">
      <RuledFrame className="py-6">
        <details className="group text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-foreground underline-offset-4 hover:underline">{t`Despre aceste date`}</summary>
          <dl className="mt-3 grid gap-x-10 gap-y-2 text-muted-foreground sm:grid-cols-2">
            <div>
              <dt className="inline">{t`Surse:`}</dt> <dd className="inline text-foreground">{t`Autoritatea Electorală Permanentă, Biroul Electoral Central`}</dd>
            </div>
            <div>
              <dt className="inline">{t`Publicat pe platformă:`}</dt> <dd className="inline text-foreground">{date(event.publication.activatedAt)}</dd>
            </div>
            <div>
              <dt className="inline">{t`Zile de vot:`}</dt> <dd className="inline text-foreground">{days.map((day) => date(day.ballotDate)).join(', ')}</dd>
            </div>
            <div>
              <dt className="inline">{t`Scrutine în date:`}</dt> <dd className="inline tabular-nums text-foreground">{contests}</dd>
            </div>
            <div>
              <dt className="inline">{t`Cheia pentru API:`}</dt> <dd className="inline font-mono text-xs text-foreground">{event.eventKey}</dd>
            </div>
          </dl>
        </details>
      </RuledFrame>
    </section>
  )
}

/** An election without a national answer (by-elections, the oldest local ones): its contests as small results. */
export function ContestCards({ event }: { readonly event: ElectionEvent }) {
  const { i18n } = useLingui()
  const format = useAnalyticsFormat()
  const day = ballotDaysOf(event).find((item) => item.offices.some((office) => office.contests > 0))
  const contests = useElectionContests(day?.occurrenceKey ?? null, {})
  if (!day) return <p className="text-sm text-muted-foreground">{t`Rezultatele acestei alegeri nu sunt încă în date.`}</p>
  if (contests.isError) return <Failed onRetry={() => void contests.refetch()} />
  if (!contests.data) return <Pending />
  const nameOf = (entry: NonNullable<ElectionContest['race']>['leader']) => {
    const line = lineFor(entry.competitor)
    return line === 'other' || line === 'ind' ? ballotName(entry.competitor.label) : lineLabel(line)
  }
  const side = (entry: NonNullable<ElectionContest['race']>['leader'], strong: boolean) => (
    <p className="mt-2 flex items-baseline justify-between gap-3 text-sm">
      <span className={cn('min-w-0', strong ? 'font-medium text-foreground' : 'text-muted-foreground')}>{nameOf(entry)}</span>
      <span className="shrink-0 tabular-nums">{entry.share ? format.pct(Number(entry.share.percent) / 100) : '—'}</span>
    </p>
  )
  return (
    <>
      <ul className="grid pl-px pt-px sm:grid-cols-2 lg:grid-cols-3">
        {contests.data.items.map((contest) => (
          <li key={contest.contestKey} className="-ml-px -mt-px border">
            <ContestLink contestKey={contest.contestKey} className="block h-full p-5 transition-colors hover:bg-muted/40">
              <p className="text-xs text-muted-foreground">{officeLabel(i18n, contest.office)}</p>
              <p className="mt-0.5 font-semibold text-foreground">{placeName(contestPlaceLabel(i18n, contest))}</p>
              {contest.race ? (
                <>
                  {side(contest.race.leader, true)}
                  <span className="mt-1.5 flex h-2 bg-muted/60" aria-hidden="true">
                    <span className={paintOf(lineFor(contest.race.leader.competitor)).swatch} style={{ width: `${contest.race.leader.share?.percent ?? 0}%` }} />
                  </span>
                  {contest.race.runnerUp ? side(contest.race.runnerUp, false) : null}
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">{t`Clasamentul nu e calculat`}</p>
              )}
            </ContestLink>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">
        {contests.data.total > contests.data.items.length
          ? t`Primele ${contests.data.items.length} din ${contests.data.total} de scrutine.`
          : plural(contests.data.total, { one: '# scrutin', few: '# scrutine', other: '# de scrutine' })}
      </p>
    </>
  )
}
