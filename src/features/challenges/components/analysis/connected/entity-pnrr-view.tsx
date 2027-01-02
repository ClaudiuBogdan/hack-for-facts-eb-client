import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowUpRight } from 'lucide-react'

import { WithheldTitle, WithheldTitleLegend } from '@/components/data-trust/withheld-title'
import { pnrrTitleState } from '@/features/pnrr/lib/withheld-title'
import { formatLei } from '@/features/public-enterprises/lib/hub-format'
import type { PnrrLiveProject } from '@/schemas/pnrr-live'
import { cn } from '@/lib/utils'
import { largestProjects, pnrrStatusLabel, pnrrTone, useEntityPnrr, type PnrrModel } from './entity-connected-data'
import { formatCount, formatDay, formatPercent, paidDateText, projectsPhrase, statusParts, valueText, type Fact, type PageLocale } from './entity-connected-format'
import { Facts, NotRead, PageCard, Pending, QuietValue, StatusMark, TallyBar } from './entity-connected-parts'

/**
 * The entity page's compact „PNRR" view: one beneficiary's own projects from the live release (its totals summed over
 * its own projects; payments said withheld where the release withholds them, never a zero), its projects by MIPE's
 * status, the largest by value with their progress, and the way to all its projects on the PNRR organisation page.
 */

const LINK = 'underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** The largest projects shown before „Toate proiectele". */
const TOP_PROJECTS = 5

function valueNote(model: PnrrModel, locale: PageLocale): string {
  if (!model.value) return ''
  const covered = model.value.covered
  const count = model.projectCount
  const all = projectsPhrase(count, locale)
  return covered === count ? t`suma celor ${all}, cum le raportează MIPE` : t`suma a ${formatCount(covered, locale)} din ${all}, cele cu valoare raportată`
}

export function EntityPnrrView({ cui, locale, onMainView }: { readonly cui: string; readonly locale: PageLocale; readonly onMainView: () => void }) {
  const state = useEntityPnrr(cui)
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
        <button type="button" onClick={onMainView} className={cn(LINK, 'mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground sm:min-h-0')}>
          {t`Înapoi la execuția bugetară`}
        </button>
      </PageCard>
    )
  }
  const model = state.data
  const asOf = formatDay(model.asOf, locale)
  const parts = statusParts(model)
  return (
    <>
      <PageCard labelledBy="entity-view-pnrr-title">
        <h2 id="entity-view-pnrr-title" className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          {t`PNRR`}
        </h2>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
          {asOf ? t`Proiectele în care instituția e beneficiar, după datele MIPE din ${asOf}.` : t`Proiectele în care e beneficiar, după datele MIPE.`}
        </p>
        <Facts facts={pnrrFacts(model, locale)} columns="grid-cols-2 sm:grid-cols-4" className="mt-5" />
        {model.physical && model.financial ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{paidDateText()}</p> : null}
        {parts.length > 0 ? (
          <div className="mt-5">
            <p className="mb-2 text-sm font-medium text-foreground">{t`Proiectele după stare`}</p>
            <TallyBar parts={parts} label={t`Proiectele după stare`} locale={locale} />
          </div>
        ) : model.projects.kind === 'loading' ? (
          <Pending lines={2} className="mt-5" />
        ) : null}
      </PageCard>

      <PageCard labelledBy="entity-view-pnrr-largest">
        <h3 id="entity-view-pnrr-largest" className="text-base font-semibold text-foreground">
          {t`Cele mai mari proiecte, după valoare`}
        </h3>
        {model.projects.kind === 'loading' ? <Pending lines={5} className="mt-4 min-h-48" /> : null}
        {model.projects.kind === 'error' ? <NotRead what={t`Lista proiectelor`} retry={model.projects.retry} className="mt-3" /> : null}
        {model.projects.kind === 'ready' ? <ProjectList rows={model.projects.data.rows} complete={model.projects.data.complete} locale={locale} /> : null}
        <div className="mt-5 flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {asOf ? t`Datele MIPE din ${asOf}.` : null} {t`Progresul e cel raportat de MIPE pentru fiecare proiect.`}
          </p>
          <Link
            to="/pnrr/organizatii/$cui"
            params={{ cui }}
            search={locale === 'en' ? { lang: 'en' } : {}}
            preload="intent"
            className={cn(LINK, 'inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-foreground sm:min-h-0')}
          >
            {t`Toate proiectele`}
            <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </PageCard>
    </>
  )
}

/** Projects, value, paid, average progress: the beneficiary's own totals. */
function pnrrFacts(model: PnrrModel, locale: PageLocale): readonly Fact[] {
  const value = valueText(model, locale)
  const reading = model.projects.kind === 'loading'
  const notRead = model.projects.kind === 'error'
  const paid = model.paid
  return [
    { key: 'projects', value: formatCount(model.projectCount, locale), label: t`Proiecte`, note: t`ca beneficiar` },
    {
      key: 'value',
      value: value ?? <QuietValue>{reading ? t`se citește…` : notRead ? t`nu s-a putut citi acum` : t`nicio valoare raportată`}</QuietValue>,
      label: t`Valoarea raportată`,
      note: value ? valueNote(model, locale) : undefined,
    },
    {
      key: 'paid',
      value:
        paid.kind === 'ready' && paid.lei !== null ? (
          formatLei(paid.lei, locale)
        ) : (
          <QuietValue>
            {paid.kind === 'withheld' ? t`nepublicat` : paid.kind === 'loading' ? t`se citește…` : paid.kind === 'error' ? t`nu s-a putut citi acum` : t`nicio plată raportată`}
          </QuietValue>
        ),
      label: t`Plătit`,
      note:
        paid.kind === 'withheld'
          ? t`ediția curentă a datelor PNRR nu publică plățile`
          : paid.kind === 'ready'
            ? t`din ${formatCount(paid.count, locale)} plăți observate`
            : undefined,
    },
    {
      key: 'progress',
      value: model.physical ? (
        formatPercent(model.physical.mean, locale)
      ) : (
        <QuietValue>{reading ? t`se citește…` : notRead ? t`nu s-a putut citi acum` : t`neraportat`}</QuietValue>
      ),
      label: t`Progres fizic mediu`,
      note: model.physical
        ? [
            model.physical.covered === model.projectCount
              ? t`media celor ${projectsPhrase(model.projectCount, locale)}`
              : t`media a ${formatCount(model.physical.covered, locale)} din ${projectsPhrase(model.projectCount, locale)}`,
            model.financial ? t`financiar: ${formatPercent(model.financial.mean, locale)}` : null,
          ]
            .filter(Boolean)
            .join('; ')
        : undefined,
    },
  ]
}

const isWithheld = (project: PnrrLiveProject) => pnrrTitleState(project.contractTitle, project.contractTitleWithheld) === 'withheld'

/** What names the link of a project without its title: the contract, which also stands under it, and the component. */
function projectFacts({ contractNumber: contract, componentCode }: PnrrLiveProject): readonly string[] {
  return [contract ? t`Contractul ${contract}` : null, componentCode].filter((fact): fact is string => Boolean(fact))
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

function ProjectList({ rows, complete, locale }: { readonly rows: readonly PnrrLiveProject[]; readonly complete: boolean; readonly locale: PageLocale }) {
  const top = largestProjects(rows).slice(0, TOP_PROJECTS)
  return (
    <>
      {!complete ? <p className="mt-1 text-xs text-muted-foreground">{t`Dintre primele ${formatCount(rows.length, locale)} proiecte citite.`}</p> : null}
      <ol className="mt-3 divide-y divide-border/70 border-y border-border/70">
        {top.map((project) => (
          <ProjectRow key={project.projectKey} project={project} locale={locale} />
        ))}
      </ol>
      {top.some((project) => project.financialProgressRatio !== null) ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{paidDateText()}</p> : null}
      {top.some(isWithheld) ? <WithheldTitleLegend className="mt-2 text-xs text-muted-foreground" /> : null}
    </>
  )
}

function ProjectRow({ project, locale }: { readonly project: PnrrLiveProject; readonly locale: PageLocale }) {
  const physical = project.physicalProgressRatio
  const financial = project.financialProgressRatio
  const status = pnrrStatusLabel(project.status)
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 py-3">
      <div className="min-w-0">
        <Link
          to="/pnrr/proiecte/$projectKey"
          params={{ projectKey: project.projectKey }}
          search={locale === 'en' ? { lang: 'en' } : {}}
          preload="intent"
          className={cn(LINK, 'text-sm font-medium leading-snug text-foreground [overflow-wrap:anywhere]')}
        >
          {isWithheld(project) ? <WithheldTitle facts={projectFacts(project)} /> : projectTitle(project)}
        </Link>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {status ? <StatusMark tone={pnrrTone(project.status)}>{status}</StatusMark> : null}
          {status && project.contractNumber ? <span aria-hidden="true">·</span> : null}
          {project.contractNumber ? <span>{t`contract ${project.contractNumber}`}</span> : null}
        </p>
      </div>
      <div className="text-right text-sm font-semibold tabular-nums text-foreground">
        {project.totalValueRon !== null ? (
          <span className="whitespace-nowrap">{formatLei(project.totalValueRon, locale)}</span>
        ) : (
          <span className="text-xs font-normal text-muted-foreground">{t`fără valoare`}</span>
        )}
      </div>
      <div className="col-span-2 flex items-center gap-3">
        <span
          className="relative h-1 flex-1 overflow-hidden rounded-full bg-muted"
          role="img"
          aria-label={physical === null ? t`Progres fizic neraportat` : t`Progres fizic ${formatPercent(physical, locale)}`}
        >
          {physical !== null ? (
            <span
              className={cn('absolute inset-y-0 left-0 rounded-full', physical >= 1 ? 'bg-status-live-fg' : 'bg-foreground/70')}
              style={{ width: `${Math.min(100, Math.max(0, physical * 100)).toFixed(1)}%` }}
            />
          ) : null}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {t`fizic ${physical === null ? '—' : formatPercent(physical, locale)} · financiar ${financial === null ? '—' : formatPercent(financial, locale)}`}
        </span>
      </div>
    </li>
  )
}
