import { useState, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Bell, Calendar, ChevronDown, MapPin } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { ChallengeEntitySubordinatesSection } from '@/features/challenges/components/analysis/challenge-entity-subordinates-section'
import { ChallengeEntityLatestReportLine } from '@/features/challenges/components/analysis/challenge-entity-latest-report-line'
import {
  CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME,
  CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME,
} from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { ChallengesContentFrame } from '@/features/challenges/components/layout/challenges-content-frame'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { cn } from '@/lib/utils'
import { INSTITUTIONS, PROTOTYPE_MARKER, useEnterprises, useEntityViewsState, usePnrr, type EntityViewId, type Institution, type ReadState } from './entity-views.data'
import { EnterprisesView } from './entity-views.enterprises'
import { VIEW_ICONS, ViewMenu, ViewNavigator, type ViewOption } from './entity-views.parts'
import { PnrrView } from './entity-views.pnrr'
import { ConnectedFamily } from './entity-views.family'

/**
 * The institution page (`/entities/$cui`) with the two new views, their menu entries and their cards on the main
 * view, stacked under „Instituții subordonate". Only the new parts read data; the rest of the page is grey stand-ins at
 * roughly the live page's heights, labelled with the live sections' titles.
 */

const VIEW_LABELS: Readonly<Record<EntityViewId, () => string>> = {
  'main-info': () => t`Execuții Bugetare`,
  contracts: () => t`Achiziții publice`,
  commitments: () => t`Angajamente`,
  ins: () => t`INS`,
  'public-enterprises': () => t`Întreprinderi publice`,
  pnrr: () => t`PNRR`,
  profile: () => t`Contact`,
}

/** `?fail=` shows a read that did not answer, for the owner to see the „not read" state on a real institution. */
type FailMode = 'none' | 'pnrr' | 'enterprises' | 'both'

function useFailMode(): { readonly mode: FailMode; readonly setMode: (mode: FailMode) => void } {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const mode: FailMode = search.fail === 'pnrr' || search.fail === 'enterprises' || search.fail === 'both' ? search.fail : 'none'
  const setMode = (next: FailMode) =>
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => {
        const merged: Record<string, unknown> = { ...previous, fail: next }
        if (next === 'none') delete merged.fail
        return merged
      },
      replace: true,
      resetScroll: false,
    })
  return { mode, setMode }
}

/**
 * A read that did not answer. The enterprises' existence is known without a read (`hasPortfolio`), so an institution
 * with none stays none; whether there is PNRR is known only from the read, so a failed PNRR read fails everywhere.
 */
const failed = <T,>(state: ReadState<T>, fail: boolean, knownWithoutRead: boolean): ReadState<T> =>
  fail && !(knownWithoutRead && state.kind === 'none') ? { kind: 'error', retry: () => undefined } : state

export function EntityViewsPage() {
  const { institution, view, setInstitution, setView } = useEntityViewsState()
  const { mode, setMode } = useFailMode()
  const enterprises = failed(useEnterprises(institution.cui), mode === 'enterprises' || mode === 'both', true)
  const pnrr = failed(usePnrr(institution.cui), mode === 'pnrr' || mode === 'both', false)

  const views: ViewOption[] = [
    { id: 'main-info', label: VIEW_LABELS['main-info']() },
    { id: 'contracts', label: VIEW_LABELS.contracts() },
    { id: 'commitments', label: VIEW_LABELS.commitments() },
    ...(institution.uat ? [{ id: 'ins' as const, label: VIEW_LABELS.ins() }] : []),
    ...(enterprises.kind !== 'none' ? [{ id: 'public-enterprises' as const, label: VIEW_LABELS['public-enterprises'](), fresh: true }] : []),
    ...(pnrr.kind === 'ready' || view === 'pnrr' ? [{ id: 'pnrr' as const, label: VIEW_LABELS.pnrr(), fresh: true }] : []),
    { id: 'profile', label: VIEW_LABELS.profile() },
  ]
  const activeView = views.some((entry) => entry.id === view) ? view : 'main-info'

  const navigator = <ViewNavigator views={views} activeView={activeView} onViewChange={setView} />
  const family = (
    <ConnectedFamily
      subordinates={<SubordinatesStandIn uat={institution.uat} />}
      enterprises={enterprises}
      pnrr={pnrr}
      onOpenEnterprises={() => setView('public-enterprises')}
      onOpenPnrr={() => setView('pnrr')}
    />
  )

  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <PickerBar current={institution} onPick={setInstitution} failMode={mode} onFailMode={setMode} />
      <ChallengesContentFrame>
        <div className={CHALLENGE_ENTITY_ANALYSIS_ROOT_CLASS_NAME}>
          <Hero institution={institution} views={views} activeView={activeView} onViewChange={setView} />
          {activeView === 'main-info' ? (
            <MainInfo family={family} navigator={navigator} uat={institution.uat} />
          ) : activeView === 'public-enterprises' ? (
            <EnterprisesView state={enterprises} />
          ) : activeView === 'pnrr' ? (
            <PnrrView state={pnrr} cui={institution.cui} />
          ) : (
            <StandIn title={VIEW_LABELS[activeView]()} height="h-96" note={t`Vizualizarea rămâne cum e azi.`} />
          )}
          {activeView !== 'main-info' ? navigator : null}
        </div>
      </ChallengesContentFrame>
    </div>
  )
}

// ──────────────────────────────────────────────────────── the picker ──

function PickerBar({
  current,
  onPick,
  failMode,
  onFailMode,
}: {
  readonly current: Institution
  readonly onPick: (key: Institution['key']) => void
  readonly failMode: FailMode
  readonly onFailMode: (mode: FailMode) => void
}) {
  const chip = (active: boolean) =>
    cn('rounded-full border px-2.5 py-1 text-left text-xs transition-colors', active ? 'border-foreground font-semibold text-foreground' : 'border-border/60 text-muted-foreground hover:text-foreground')
  return (
    <div className="mx-auto w-full max-w-3xl space-y-2 border-b border-dashed px-4 pb-3 pt-4 sm:px-6 lg:px-10">
      <nav aria-label={t`Alege instituția`} className="flex flex-wrap gap-1.5">
        {INSTITUTIONS.map((entry) => (
          <button key={entry.key} type="button" aria-pressed={entry.key === current.key} onClick={() => onPick(entry.key)} className={chip(entry.key === current.key)}>
            {formatEntityDisplayName(entry.name, 'ro')} <span className="font-normal text-muted-foreground">· {entry.note}</span>
          </button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span>{t`Stare:`}</span>
        {(['none', 'enterprises', 'pnrr', 'both'] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={mode === failMode} onClick={() => onFailMode(mode)} className={chip(mode === failMode)}>
            {mode === 'none' ? t`citiri reale` : mode === 'enterprises' ? t`întreprinderi necitite` : mode === 'pnrr' ? t`PNRR necitit` : t`ambele necitite`}
          </button>
        ))}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────── the hero ──

/** The live header's look (`ChallengeEntityAnalysisHeader`), its view menu widened to the new views. Year and bell are stand-ins. */
function Hero({
  institution,
  views,
  activeView,
  onViewChange,
}: {
  readonly institution: Institution
  readonly views: readonly ViewOption[]
  readonly activeView: EntityViewId
  readonly onViewChange: (view: EntityViewId) => void
}) {
  const [open, setOpen] = useState(false)
  const ActiveIcon = VIEW_ICONS[activeView]
  const activeLabel = views.find((entry) => entry.id === activeView)?.label ?? ''
  return (
    <section className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
      <div className={CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME}>
        <div className="space-y-2">
          <h1 className="text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl">
            {formatEntityDisplayName(institution.name, 'ro')}
          </h1>
          <ChallengeEntityLatestReportLine entityCui={institution.cui} locale="ro" />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Badge variant="outline" className="gap-1.5 px-3 py-1">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {institution.county}
          </Badge>
        </div>
        <div className={CHALLENGE_ENTITY_HERO_CONTROLS_CLASS_NAME}>
          <ResponsivePopover
            open={open}
            onOpenChange={setOpen}
            align="start"
            mobileSide="bottom"
            title={t`Alege vizualizarea`}
            className="min-h-0 max-h-[70vh] sm:w-auto sm:p-0"
            trigger={
              <button
                type="button"
                data-testid="entity-views-menu-trigger"
                aria-label={t`${activeLabel} — Alege vizualizarea entității`}
                className="col-span-2 inline-flex min-w-0 items-center justify-start gap-2 rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:col-span-1"
              >
                <ActiveIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 truncate">{activeLabel}</span>
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            }
            content={
              <ViewMenu
                title={t`Alege Vizualizarea`}
                views={views}
                activeView={activeView}
                onViewChange={(next) => {
                  setOpen(false)
                  onViewChange(next)
                }}
              />
            }
          />
          <span className="inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground tabular-nums sm:justify-start">
            <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>2025</span>
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
          </span>
          <span className="inline-flex h-9 w-9 items-center justify-center justify-self-end rounded-full border border-border/60 bg-muted/40 text-foreground" aria-hidden="true">
            <Bell className="h-4 w-4" />
          </span>
        </div>
      </div>
    </section>
  )
}

// ──────────────────────────────────────────────────── the main view ──

/** The main view, top to bottom as the live page orders it; the family where „Instituții subordonate" stands. */
function MainInfo({ family, navigator, uat }: { readonly family: ReactNode; readonly navigator: ReactNode; readonly uat: boolean }) {
  return (
    <>
      <StandIn height="h-28" lines={2} />
      <KpiStandIns />
      <StandIn title={t`Evoluție financiară`} height="h-[420px]" />
      <PillStandIns count={3} />
      {uat ? <StandIn title={t`Cheltuieli UAT`} height="h-[460px]" /> : null}
      <StandIn title={t`Distribuția cheltuielilor`} height="h-[640px]" />
      <PillStandIns count={2} />
      {family}
      <StandIn title={t`Rapoarte`} height="h-56" />
      {navigator}
      <StandIn title={t`Întrebări frecvente`} height="h-48" />
    </>
  )
}

// ─────────────────────────────────────────────────────── stand-ins ──

/** A live section, greyed: its title, a body of its height, no figures. */
function StandIn({ title, height, lines = 0, note }: { readonly title?: string; readonly height: string; readonly lines?: number; readonly note?: string }) {
  return (
    <div className="rounded-[28px] border border-border/50 bg-card px-4 py-5 sm:px-6" aria-hidden="true">
      {title ? <p className="text-lg font-bold tracking-tight text-muted-foreground/80">{title}</p> : null}
      {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
      {lines > 0 ? (
        <div className="space-y-2">
          {Array.from({ length: lines }, (_, index) => (
            <div key={index} className={cn('h-4 rounded bg-muted', index === lines - 1 ? 'w-2/3' : 'w-full')} />
          ))}
        </div>
      ) : (
        <div className={cn('mt-4 rounded-2xl bg-muted/70', height)} />
      )}
    </div>
  )
}

function KpiStandIns() {
  return (
    <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">
      {[t`Venituri`, t`Cheltuieli`, t`Balanță`].map((label) => (
        <div key={label} className="rounded-[24px] border border-border/50 bg-card px-5 py-4">
          <p className="text-sm text-muted-foreground">{label}</p>
          <div className="mt-3 h-7 w-28 rounded bg-muted" />
          <div className="mt-3 h-4 w-20 rounded bg-muted/70" />
        </div>
      ))}
    </div>
  )
}

function PillStandIns({ count }: { readonly count: number }) {
  return (
    <div className="flex flex-wrap gap-2" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="h-9 w-36 rounded-full border border-border/60 bg-muted/40" />
      ))}
    </div>
  )
}

/**
 * „Instituții subordonate": the live section itself (`ChallengeEntitySubordinatesSection`), held in its loading state
 * since its rankings come from the live page's analytics reads. Its head is the real one, so the cards under it can be
 * judged against it.
 */
function SubordinatesStandIn({ uat }: { readonly uat: boolean }) {
  return (
    <ChallengeEntitySubordinatesSection
      locale="ro"
      subject={uat ? 'city-hall' : 'entity'}
      items={[]}
      totalResultsCount={0}
      isLoading
      isError={false}
      onRetry={() => undefined}
      normalizationOptions={{ normalization: 'total', currency: 'RON' }}
    />
  )
}
