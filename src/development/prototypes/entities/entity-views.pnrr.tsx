import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowUpRight } from 'lucide-react'

import { formatLei } from '@/features/public-enterprises/lib/hub-format'
import type { PnrrLiveProject } from '@/schemas/pnrr-live'
import { cn } from '@/lib/utils'
import { largestProjects, orderStatuses, pnrrStatusLabel, pnrrTone, type PnrrModel, type ReadState } from './entity-views.data'
import { CardFigures, Facts, FamilyCard, formatCount, formatDay, formatPercent, NotRead, PageCard, Pending, QuietValue, StatusMark, TallyBar, type Fact, type TallyPart } from './entity-views.parts'

/**
 * The PNRR card on the main view and the compact „PNRR" view: one beneficiary's own projects, from the live release.
 * Its totals are its own (summed over its projects); the payments are said withheld where the release withholds
 * them, never a zero.
 */

const LINK = 'underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** The largest projects shown before „Toate proiectele". */
const TOP_PROJECTS = 5

function projectWord(count: number): string {
  if (count === 1) return t`proiect`
  const rest = count % 100
  return count === 0 || (rest >= 1 && rest <= 19) ? t`proiecte` : t`de proiecte`
}

/** „1 proiect", „12 proiecte", „23 de proiecte". */
function projectsPhrase(count: number): string {
  return `${formatCount(count)} ${projectWord(count)}`
}

function statusParts(model: PnrrModel): readonly TallyPart[] {
  return orderStatuses(model.statuses).map((status) => ({
    key: status.value,
    label: pnrrStatusLabel(status.value) ?? t`Fără stare`,
    count: status.count,
    tone: pnrrTone(status.value),
  }))
}

/** The value as read: a floor where some projects were not read or carry no value. */
function valueText(model: PnrrModel): string | null {
  if (!model.value) return null
  const lei = formatLei(model.value.value, 'ro')
  return model.value.complete ? lei : t`≥ ${lei}`
}

function valueNote(model: PnrrModel): string {
  if (!model.value) return ''
  const covered = model.value.covered
  const count = model.projectCount
  const all = projectsPhrase(count)
  return covered === count ? t`suma celor ${all}, cum le raportează MIPE` : t`suma a ${formatCount(covered)} din ${all}, cele cu valoare raportată`
}

// ─────────────────────────────────────────────────────── the card ──

/**
 * The main view's „PNRR" card, under the enterprises card (or right under „Instituții subordonate" where there is
 * none): the count of projects in the head's chip, the beneficiary's own reported value and mean physical progress,
 * the projects by MIPE's status, the release's date, the way to the view. The family shows it only once the read
 * names the institution, or to say the read failed (`showPnrrCard`).
 */
export function PnrrCard({ state, onOpen }: { readonly state: ReadState<PnrrModel>; readonly onOpen: () => void }) {
  if (state.kind === 'none') return null
  const model = state.kind === 'ready' ? state.data : null
  const asOf = model ? formatDay(model.asOf) : null
  return (
    <FamilyCard
      id="entity-card-pnrr"
      title={t`PNRR`}
      chip={model ? projectsPhrase(model.projectCount) : null}
      description={t`Proiectele în care instituția e beneficiar, după datele MIPE.`}
      note={asOf ? t`Datele MIPE din ${asOf}.` : null}
      action={model ? t`Vezi proiectele` : null}
      onAction={onOpen}
    >
      {state.kind === 'loading' ? <Pending lines={3} className="min-h-28" /> : null}
      {state.kind === 'error' ? <NotRead what={t`Proiectele PNRR`} retry={state.retry} /> : null}
      {model ? (
        <>
          {model.projects.kind === 'error' ? <NotRead what={t`Valorile proiectelor`} retry={model.projects.retry} /> : <CardFigures facts={cardFacts(model)} />}
          <TallyBar parts={statusParts(model)} label={t`Proiectele după stare`} />
        </>
      ) : null}
    </FamilyCard>
  )
}

/** Value and mean physical progress: the beneficiary's own, over its own projects; words while the rows read. */
function cardFacts(model: PnrrModel): readonly Fact[] {
  const reading = model.projects.kind === 'loading'
  const value = valueText(model)
  const partial = model.value !== null && model.value.covered < model.projectCount
  return [
    {
      key: 'value',
      value: value ?? <QuietValue>{reading ? t`se citește…` : t`nicio valoare raportată`}</QuietValue>,
      label: t`valoarea raportată a proiectelor`,
      note: partial && model.value ? t`din ${formatCount(model.value.covered)} proiecte cu valoare` : undefined,
    },
    {
      key: 'physical',
      value: model.physical ? formatPercent(model.physical.mean) : <QuietValue>{reading ? t`se citește…` : t`neraportat`}</QuietValue>,
      label: t`progres fizic mediu`,
      note: model.financial ? t`financiar: ${formatPercent(model.financial.mean)}` : undefined,
    },
  ]
}

// ─────────────────────────────────────────────────────────── the view ──

export function PnrrView({ state, cui }: { readonly state: ReadState<PnrrModel>; readonly cui: string }) {
  if (state.kind === 'loading') {
    return (
      <PageCard>
        <Pending lines={6} className="min-h-64" />
      </PageCard>
    )
  }
  if (state.kind === 'error') {
    return (
      <PageCard>
        <NotRead what={t`Proiectele PNRR`} retry={state.retry} />
      </PageCard>
    )
  }
  if (state.kind === 'none') {
    return (
      <PageCard>
        <p className="text-sm text-muted-foreground">{t`Instituția nu apare ca beneficiar al vreunui proiect PNRR în ediția curentă.`}</p>
      </PageCard>
    )
  }
  const model = state.data
  const asOf = formatDay(model.asOf)
  return (
    <>
      <PageCard labelledBy="entity-view-pnrr-title">
        <h2 id="entity-view-pnrr-title" className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          {t`PNRR`}
        </h2>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
          {asOf
            ? t`Proiectele în care instituția e beneficiar, după datele MIPE din ${asOf}.`
            : t`Proiectele în care e beneficiar, după datele MIPE.`}
        </p>
        <Facts facts={pnrrFacts(model)} columns="grid-cols-2 sm:grid-cols-4" className="mt-5" />
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium text-foreground">{t`Proiectele după stare`}</p>
          <TallyBar parts={statusParts(model)} label={t`Proiectele după stare`} />
        </div>
      </PageCard>

      <PageCard labelledBy="entity-view-pnrr-largest">
        <h3 id="entity-view-pnrr-largest" className="text-base font-semibold text-foreground">
          {t`Cele mai mari proiecte, după valoare`}
        </h3>
        {model.projects.kind === 'loading' ? <Pending lines={5} className="mt-4 min-h-48" /> : null}
        {model.projects.kind === 'error' ? <NotRead what={t`Lista proiectelor`} retry={model.projects.retry} className="mt-3" /> : null}
        {model.projects.kind === 'ready' ? <ProjectList rows={model.projects.data.rows} complete={model.projects.data.complete} /> : null}
        <div className="mt-5 flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {asOf ? t`Datele MIPE din ${asOf}.` : null} {t`Progresul e cel raportat de MIPE pentru fiecare proiect.`}
          </p>
          <Link to="/pnrr/organizatii/$cui" params={{ cui }} preload="intent" className={cn(LINK, 'inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-foreground sm:min-h-0')}>
            {t`Toate proiectele`}
            <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </PageCard>
    </>
  )
}

/** Projects, value, paid, average progress: the beneficiary's own totals. */
function pnrrFacts(model: PnrrModel): readonly Fact[] {
  const value = valueText(model)
  const reading = model.projects.kind === 'loading'
  const notRead = model.projects.kind === 'error'
  const paid = model.paid
  return [
    { key: 'projects', value: formatCount(model.projectCount), label: t`Proiecte`, note: t`ca beneficiar` },
    {
      key: 'value',
      value: value ?? <QuietValue>{reading ? t`se citește…` : notRead ? t`nu s-a putut citi acum` : t`nicio valoare raportată`}</QuietValue>,
      label: t`Valoarea raportată`,
      note: value ? valueNote(model) : undefined,
    },
    {
      key: 'paid',
      value:
        paid.kind === 'ready' && paid.lei !== null ? (
          formatLei(paid.lei, 'ro')
        ) : (
          <QuietValue>{paid.kind === 'withheld' ? t`nepublicat` : paid.kind === 'loading' ? t`se citește…` : paid.kind === 'error' ? t`nu s-a putut citi acum` : t`nicio plată raportată`}</QuietValue>
        ),
      label: t`Plătit`,
      note: paid.kind === 'withheld' ? t`ediția curentă a datelor PNRR nu publică plățile` : paid.kind === 'ready' ? t`din ${formatCount(paid.count)} plăți observate` : undefined,
    },
    {
      key: 'progress',
      value: model.physical ? formatPercent(model.physical.mean) : <QuietValue>{reading ? t`se citește…` : t`neraportat`}</QuietValue>,
      label: t`Progres fizic mediu`,
      note: model.physical
        ? [
            model.physical.covered === model.projectCount ? t`media celor ${projectsPhrase(model.projectCount)}` : t`media a ${formatCount(model.physical.covered)} din ${projectsPhrase(model.projectCount)}`,
            model.financial ? t`financiar: ${formatPercent(model.financial.mean)}` : null,
          ]
            .filter(Boolean)
            .join('; ')
        : undefined,
    },
  ]
}

/** A source title in capitals reads as shouting in a list: set it in sentence case; mixed-case titles stay as written. */
function projectTitle(project: PnrrLiveProject): string {
  const title = project.contractTitle?.replace(/\s+/gu, ' ').trim()
  if (!title) {
    const contract = project.contractNumber
    return contract ? t`Contractul ${contract}` : t`Proiect fără titlu în sursă`
  }
  if (title !== title.toLocaleUpperCase('ro-RO')) return title
  const lower = title.toLocaleLowerCase('ro-RO')
  return lower.charAt(0).toLocaleUpperCase('ro-RO') + lower.slice(1)
}

function ProjectList({ rows, complete }: { readonly rows: readonly PnrrLiveProject[]; readonly complete: boolean }) {
  const top = largestProjects(rows).slice(0, TOP_PROJECTS)
  return (
    <>
      {!complete ? <p className="mt-1 text-xs text-muted-foreground">{t`Dintre primele ${formatCount(rows.length)} proiecte citite.`}</p> : null}
      <ol className="mt-3 divide-y divide-border/70 border-y border-border/70">
        {top.map((project) => (
          <ProjectRow key={project.projectKey} project={project} />
        ))}
      </ol>
    </>
  )
}

function ProjectRow({ project }: { readonly project: PnrrLiveProject }) {
  const physical = project.physicalProgressRatio
  const financial = project.financialProgressRatio
  const status = pnrrStatusLabel(project.status)
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 py-3">
      <div className="min-w-0">
        <Link to="/pnrr/proiecte/$projectKey" params={{ projectKey: project.projectKey }} preload="intent" className={cn(LINK, 'text-sm font-medium leading-snug text-foreground [overflow-wrap:anywhere]')}>
          {projectTitle(project)}
        </Link>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {status ? <StatusMark tone={pnrrTone(project.status)}>{status}</StatusMark> : null}
          {project.contractNumber ? <span>{t`· contract ${project.contractNumber}`}</span> : null}
        </p>
      </div>
      <div className="text-right text-sm font-semibold tabular-nums text-foreground">
        {project.totalValueRon !== null ? <span className="whitespace-nowrap">{formatLei(project.totalValueRon, 'ro')}</span> : <span className="text-xs font-normal text-muted-foreground">{t`fără valoare`}</span>}
      </div>
      <div className="col-span-2 flex items-center gap-3">
        <span className="relative h-1 flex-1 overflow-hidden rounded-full bg-muted" role="img" aria-label={physical === null ? t`Progres fizic neraportat` : t`Progres fizic ${formatPercent(physical)}`}>
          {physical !== null ? <span className={cn('absolute inset-y-0 left-0 rounded-full', physical >= 1 ? 'bg-emerald-500' : 'bg-foreground/70')} style={{ width: `${Math.min(100, Math.max(0, physical * 100)).toFixed(1)}%` }} /> : null}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {t`fizic ${physical === null ? '—' : formatPercent(physical)} · financiar ${financial === null ? '—' : formatPercent(financial)}`}
        </span>
      </div>
    </li>
  )
}
