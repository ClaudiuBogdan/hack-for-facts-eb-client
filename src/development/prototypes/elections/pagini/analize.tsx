import { useId, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Link2 } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { CurseFigures, CurseSection } from '@/features/elections/analytics/components/curse-view'
import { curseNotes } from '@/features/elections/analytics/lib/curse-notes'
import { MandateFigures, MandateSection, type SectionLink } from '@/features/elections/analytics/components/mandate-view'
import { useLocalMandates } from '@/features/elections/analytics/hooks/use-elections-analytics'
import { viewSpec } from '@/features/elections/analytics/lib/analytics-views'
import { mandateNotes } from '@/features/elections/analytics/lib/mandate-notes'
import { ROMANIA_COUNTIES, countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import { CaveatsMarker, useFormat } from '../shared/parts'
import { useElectionEvents } from './data'
import { PROTOTYPE_MARKER, TabPending, WayHome, useActiveSection } from './parts'
import { views, type TabSpec, type ViewKey, type ViewSpec } from './tabs'

/**
 * `/alegeri/analize` in two heads, the same live body under each (client-dev-polish, 2026-11-28: no owner decision
 * yet between the national budget's analysis head and legislation's; show both side by side):
 * - `buget`: the national budget's — the question as the headline over the lattice, the controls row under it with
 *   the one caveats marker, the pinned bar of the five views, each view's tabs as stacked sections under a jump row;
 * - `legislatie`: legislation's — the slim shell with the sibling pages pinned, the question as an h2, the views and
 *   the tabs as two rows of toggles, one tab's answer at a time.
 * The mandate and mayoral race views use the election client’s live components.
 */

type Choice = { readonly view: ViewKey; readonly tab: string; readonly judet: string | null }

function useChoice(): readonly [Choice, (patch: Partial<Choice>) => void] {
  const [choice, setChoice] = useState<Choice>({ view: 'mandate', tab: 'primarii', judet: null })
  const set = (patch: Partial<Choice>) =>
    setChoice((was) => {
      const view = patch.view ?? was.view
      const tab = patch.tab ?? (patch.view && patch.view !== was.view ? (views().find((spec) => spec.key === view)?.tabs[0]?.key ?? '') : was.tab)
      return { view, tab, judet: patch.judet === undefined ? was.judet : patch.judet }
    })
  return [choice, set]
}

const specOf = (view: ViewKey) => views().find((spec) => spec.key === view) ?? (views()[0] as ViewSpec)
const COUNTIES = ROMANIA_COUNTIES.slice().sort((a, b) => a.nameRo.localeCompare(b.nameRo, 'ro'))

// ───────────────────────────────────────────────────────────── shared pieces ──

/** The county as a phrase of the question, labelling the picker beside it; „în toată țara" when none is chosen. */
function CountyPhrase({ judet, pickerId, country }: { readonly country: boolean; readonly judet: string | null; readonly pickerId: string }) {
  return (
    <label htmlFor={pickerId} className="cursor-pointer underline decoration-muted-foreground/35 decoration-dotted decoration-2 underline-offset-[0.18em]">
      {judet === 'B' ? t`în București` : judet ? t`în județul ${countyNameRo(judet) ?? judet}` : country ? t`în toată țara` : t`într-un județ`}
    </label>
  )
}

function CountyPicker({ id, judet, onChange, className, country }: { readonly country: boolean; readonly id: string; readonly judet: string | null; readonly onChange: (code: string | null) => void; readonly className?: string }) {
  return (
    <select
      id={id}
      value={judet ?? ''}
      onChange={(event) => onChange(event.target.value || null)}
      className={cn('h-9 rounded-md border bg-background px-2 text-sm text-foreground', className)}
      aria-label={t`Județul`}
    >
      <option value="">{country ? t`Toată țara` : t`Alege un județ`}</option>
      {COUNTIES.map((county) => (
        <option key={county.code} value={county.code}>
          {county.nameRo}
        </option>
      ))}
    </select>
  )
}

function CopyLink({ choice, section }: { readonly choice: Choice; readonly section: string }) {
  const copy = () => {
    const address = new URL('/alegeri/analize', window.location.origin)
    address.searchParams.set('tip', choice.view)
    address.searchParams.set('dupa', section)
    if (choice.judet && (choice.view === 'mandate' || choice.view === 'curse')) address.searchParams.set('judet', choice.judet)
    void navigator.clipboard.writeText(address.href)
  }
  return (
    <button
      type="button"
      className="inline-flex size-9 items-center justify-center text-muted-foreground hover:text-foreground"
      aria-label={t`Copiază adresa întrebării`}
      title={t`Copiază adresa întrebării`}
      onClick={copy}
    >
      <Link2 className="size-4" aria-hidden="true" />
    </button>
  )
}

function useViewNotes(view: ViewKey, county: string | null): readonly ReactNode[] {
  const mandates = useLocalMandates(undefined, view === 'mandate')
  if (view !== 'mandate' && view !== 'curse') return []
  const { alerts, facts } = view === 'curse' ? curseNotes() : mandateNotes(mandates.data, county ?? undefined)
  return [...alerts, ...facts]
}

function useSourceDay(): string | null {
  const events = useElectionEvents()
  const format = useFormat()
  const at = events.data?.find((event) => event.eventKey === 'ro:local:2024')?.publication?.activatedAt
  return at ? format.day(at) : null
}

function SourcesLine({ className }: { readonly className?: string }) {
  const day = useSourceDay()
  return <p className={cn('text-sm text-muted-foreground', className)}>{day ? t`Surse: rezultatele oficiale, publicate în platformă pe ${day}.` : t`Surse: rezultatele oficiale.`}</p>
}

// ───────────────────────────────────────────────────────────── the Mandate view ──

const sectionAnchor = (view: ViewKey): SectionLink => (key) => (label, className) => (
  <a href={`#${view}-${key}`} className={className}>{label}</a>
)

function ViewFigures({ choice, onJudet, pickerId, sectionLink }: {
  readonly choice: Choice
  readonly onJudet: (county: string) => void
  readonly pickerId: string
  readonly sectionLink: SectionLink
}) {
  if (choice.view === 'mandate') return <MandateFigures judet={choice.judet ?? undefined} sectionLink={sectionLink} />
  const selectCounty = (county: string) => {
    onJudet(county)
    document.getElementById(pickerId)?.focus()
  }
  return <CurseFigures judet={choice.judet ?? undefined} year={2024} sectionLink={sectionLink} onJudet={selectCounty} />
}

function TabBody({ view, tab, judet, onJudet }: { readonly view: ViewKey; readonly tab: TabSpec; readonly judet: string | null; readonly onJudet: (code: string | null) => void }) {
  if (view === 'curse') return <CurseSection section={tab.key} judet={judet ?? undefined} year={2024} />
  if (view === 'mandate' && (tab.state === 'built' || tab.state === 'partly')) return <MandateSection section={tab.key} judet={judet ?? undefined} onJudet={(code) => onJudet(code ?? null)} />
  return <TabPending state={tab.state === 'built' ? 'later' : tab.state}>{tab.note}</TabPending>
}

function sectionNames(view: ViewKey, tab: TabSpec, county: string | null) {
  if (view === 'mandate' || view === 'curse') {
    const section = viewSpec(view, county ?? undefined).sections.find((entry) => entry.key === tab.key)
    if (section) return section
  }
  return { label: tab.label, title: tab.label }
}

// ───────────────────────────────────────────────────────────── head A: the national budget's ──

export function AnalyticsBudgetHead() {
  const [choice, set] = useChoice()
  const spec = specOf(choice.view)
  const pickerId = useId()
  const notes = useViewNotes(choice.view, choice.judet)
  const ids = spec.tabs.map((tab) => `${spec.key}-${tab.key}`)
  const active = useActiveSection(ids)
  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']" data-dev-marker={PROTOTYPE_MARKER}>
      <section className="relative border-b" aria-labelledby="alegeri-analize-titlu">
        <TwoLayerLattice idPrefix="alegeri-analize" />
        <RuledFrame className="py-10 sm:py-12 lg:py-14">
          <CornerTicks />
          <WayHome trail={[{ label: t`Alegeri`, href: '/development/elections/pagini?v=principal' }, { label: t`Analize` }]} />
          <h1 id="alegeri-analize-titlu" className="mt-6 max-w-5xl text-[clamp(2rem,6vw,3.75rem)] font-extrabold leading-[1.02] tracking-tighter text-foreground sm:mt-8">
            {spec.question}
            {choice.view === 'mandate' || choice.view === 'curse' ? (
              <>
                , <CountyPhrase judet={choice.judet} pickerId={pickerId} country={choice.view !== 'curse'} />
              </>
            ) : null}
          </h1>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
            <CountyPicker country={choice.view !== 'curse'} id={pickerId} judet={choice.judet} onChange={(judet) => set({ judet })} />
            <CopyLink choice={choice} section={active?.startsWith(choice.view + '-') ? active.slice(choice.view.length + 1) : choice.tab} />
            {notes.length ? <CaveatsMarker notes={notes} /> : null}
          </div>
          <span className="absolute inset-x-0 top-full z-30 mt-px">
            <CruxMarks />
          </span>
        </RuledFrame>
      </section>

      <div className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <nav aria-label={t`Vederile`}>
          <RuledFrame className="py-0">
            <ol className="grid grid-cols-5 sm:flex sm:gap-6">
              {views().map((view) => {
                const current = view.key === choice.view
                return (
                  <li key={view.key}>
                    <button
                      type="button"
                      aria-pressed={current}
                      onClick={() => set({ view: view.key })}
                      className={cn(
                        'flex h-full min-h-11 w-full flex-col items-center gap-1 border-b-2 py-2 text-center text-[0.6875rem] leading-tight transition-colors sm:w-auto sm:flex-row sm:gap-2 sm:py-0 sm:text-sm',
                        current ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <view.icon className={cn('size-4 shrink-0', current && 'text-primary')} aria-hidden="true" />
                      {view.label}
                    </button>
                  </li>
                )
              })}
            </ol>
          </RuledFrame>
        </nav>
        <nav aria-label={t`Secțiunile vederii`} className="border-t">
          <RuledFrame className="py-0">
            <ol className="-mx-2.5 flex overflow-x-auto">
              {spec.tabs.map((tab) => {
                const id = `${spec.key}-${tab.key}`
                return (
                  <li key={tab.key} className="shrink-0">
                    <a
                      href={`#${id}`}
                      aria-current={active === id ? 'location' : undefined}
                      className={cn(
                        'relative inline-flex h-10 items-center gap-1.5 px-2.5 text-sm transition-colors hover:text-foreground',
                        'after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0',
                        active === id ? 'text-foreground after:opacity-100' : 'text-muted-foreground',
                      )}
                    >
                      {sectionNames(spec.key, tab, choice.judet).label}
                      {tab.state === 'waits' ? <span className="size-1.5 rounded-full border border-current" aria-label={t`încă nu e în date`} /> : null}
                    </a>
                  </li>
                )
              })}
            </ol>
          </RuledFrame>
        </nav>
      </div>

      {choice.view === 'mandate' || choice.view === 'curse' ? (
        <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
          <RuledFrame>
            <ViewFigures choice={choice} pickerId={pickerId} onJudet={(judet) => set({ judet })} sectionLink={sectionAnchor(choice.view)} />
          </RuledFrame>
        </section>
      ) : null}

      {spec.tabs.map((tab) => (
        <section key={tab.key} id={`${spec.key}-${tab.key}`} className="scroll-mt-28 border-b" aria-labelledby={`${spec.key}-${tab.key}-titlu`}>
          <RuledFrame className="py-12 sm:py-16">
            <h2 id={`${spec.key}-${tab.key}-titlu`} className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {sectionNames(spec.key, tab, choice.judet).title}
            </h2>
            <div className="mt-8">
              <TabBody view={spec.key} tab={tab} judet={choice.judet} onJudet={(judet) => set({ judet })} />
            </div>
          </RuledFrame>
        </section>
      ))}

      <footer className="border-b bg-muted/20">
        <RuledFrame className="py-6">
          <SourcesLine />
        </RuledFrame>
      </footer>
    </div>
  )
}

// ───────────────────────────────────────────────────────────── head B: legislation's ──

export function AnalyticsLegalShell() {
  const [choice, set] = useChoice()
  const spec = specOf(choice.view)
  const tab = spec.tabs.find((item) => item.key === choice.tab) ?? spec.tabs[0]
  const pickerId = useId()
  const notes = useViewNotes(choice.view, choice.judet)
  const day = useSourceDay()
  return (
    <div className="relative min-h-screen w-full min-w-0 overflow-x-clip bg-background [font-feature-settings:'ss03']" data-dev-marker={PROTOTYPE_MARKER}>
      <header className="relative border-b">
        <RuledFrame className="py-8 sm:py-10">
          <WayHome trail={[{ label: t`Alegeri`, href: '/development/elections/pagini?v=principal' }, { label: t`Analize` }]} />
          <h1 className="mt-3 text-3xl font-extrabold leading-[1.02] tracking-tighter text-foreground sm:mt-4 sm:text-5xl">{t`Analiza alegerilor`}</h1>
          <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground">{t`Partidele, mandatele, harta, prezența și cursele, din rezultatele oficiale.`}</p>
          <p className="mt-3 text-sm text-muted-foreground">{day ? t`Rezultatele oficiale · publicate pe ${day}` : t`Rezultatele oficiale`}</p>
          <span className="absolute inset-x-0 top-full z-30 mt-px" aria-hidden="true">
            <CruxMarks />
          </span>
        </RuledFrame>
      </header>

      <nav aria-label={t`Paginile alegerilor`} className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
        <RuledFrame className="overflow-x-auto py-0">
          <ul className="flex shrink-0 gap-5 sm:gap-6">
            {[
              { key: 'principal', label: t`Alegeri`, href: '/development/elections/pagini?v=principal' },
              { key: 'analize', label: t`Analize`, href: null },
              { key: 'loc', label: t`Localități`, href: '/development/elections/localitate' },
            ].map((page) => (
              <li key={page.key} className="shrink-0">
                {page.href ? (
                  <a href={page.href} className="relative inline-flex min-h-11 items-center whitespace-nowrap text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {page.label}
                  </a>
                ) : (
                  <span aria-current="page" className="relative inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-foreground">
                    {page.label}
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" aria-hidden="true" />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </RuledFrame>
      </nav>

      <RuledFrame className="py-8 sm:py-10">
        <div className="flex min-w-0 flex-col gap-10">
          <section aria-label={t`Întrebarea`}>
            <h2 className="max-w-[30ch] text-2xl font-semibold leading-snug tracking-tight text-foreground sm:text-4xl">
              {spec.question}
              {choice.view === 'mandate' || choice.view === 'curse' ? (
                <>
                  , <CountyPhrase judet={choice.judet} pickerId={pickerId} country={choice.view !== 'curse'} />
                </>
              ) : null}
            </h2>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <CountyPicker country={choice.view !== 'curse'} id={pickerId} judet={choice.judet} onChange={(judet) => set({ judet })} />
              <CopyLink choice={choice} section={choice.tab} />
              {notes.length ? <CaveatsMarker notes={notes} /> : null}
            </div>
          </section>
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-sm font-medium text-muted-foreground">{t`Privește după`}</p>
              <IndicatorToggle<ViewKey>
                className="mt-2 grid-flow-row grid-cols-2 min-[400px]:grid-cols-3 lg:grid-cols-5"
                label={t`Privește după`}
                value={choice.view}
                onChange={(view) => set({ view })}
                options={views().map((view) => ({ key: view.key, label: view.label }))}
              />
            </div>
            <IndicatorToggle<string>
              className="grid-flow-row grid-cols-2 min-[400px]:grid-cols-3 lg:grid-cols-6"
              label={t`Secțiunea`}
              value={tab?.key ?? ''}
              onChange={(key) => set({ tab: key })}
              options={spec.tabs.map((item) => ({ key: item.key, label: item.state === 'waits' ? `${item.label} · ${t`încă nu`}` : sectionNames(spec.key, item, choice.judet).label }))}
            />
          </div>
          {choice.view === 'mandate' || choice.view === 'curse' ? (
            <div className="border-y">
              <ViewFigures choice={choice} pickerId={pickerId} onJudet={(judet) => set({ judet })} sectionLink={(key) => (label, className) => (
                <button type="button" className={className} onClick={() => set({ tab: key })}>{label}</button>
              )} />
            </div>
          ) : null}
          {tab ? (
            <section aria-label={sectionNames(spec.key, tab, choice.judet).label}>
              <h3 className="text-xl font-semibold tracking-tight text-foreground">{sectionNames(spec.key, tab, choice.judet).title}</h3>
              <div className="mt-6">
                <TabBody view={spec.key} tab={tab} judet={choice.judet} onJudet={(judet) => set({ judet })} />
              </div>
            </section>
          ) : null}
          <SourcesLine className="border-t pt-6" />
        </div>
      </RuledFrame>
    </div>
  )
}

/** The analytics prototype's address (the front door's bands and start cards link here). */
export const ANALYTICS_HREF = '/development/elections/pagini?v=analize-buget'
