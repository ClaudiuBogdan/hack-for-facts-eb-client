import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft, ChartColumn, Grid3x3, Table2, type LucideIcon } from 'lucide-react'
import { HeadlinePhrase } from '@/components/filters/filter-sheet/headline-phrase'
import { HEADLINE_ROOM, headlineSize } from '@/components/filters/filter-sheet/headline-room'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { LEGAL_ANALYTICS_UNAVAILABLE, LegalAnalyticsError } from '@/features/legal/api/legal-analytics-api'
import { AnalyticsProblem } from '@/features/legal/components/analytics/analytics-notes'
import { useLegalAnalytics } from '@/features/legal/hooks/use-legislation-analytics'
import { useLegislationFrontier } from '@/features/legal/hooks/use-legislation-frontier'
import { fmt } from '@/features/legal/lib/analytics-format'
import { analyticsNotes } from '@/features/legal/lib/analytics-notes-text'
import type { Form } from '@/features/legal/lib/analytics-question'
import { formatLegalDate } from '@/features/legal/lib/legal-format'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsHead, LegalAnalyticsSeries, LegalAnalyticsSummary } from '@/schemas/legal-analytics'
import { Answer, shareText } from './analytics2.answer'
import { AddFilter, CopyLink, FilterSheet2, FiltersButton, NotesMarker, PeriodMenu, QuestionsMenu } from './analytics2.controls'
import {
  BAND_FIRST_YEAR,
  actsOutside,
  axisWords,
  filterArgs2,
  filterArgsEveryYear,
  fullestYear,
  isDataTab,
  phrasesOf,
  readQuestion2,
  searchOfQuestion2,
  sentenceOf,
  subjectOf,
  withoutPhrase,
  yearBars,
  type Question2,
  type YearBar,
} from './analytics2.model'

/**
 * `/legislation/analytics`, redesigned (spec docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md):
 * the companies and procurement analysis pages' shape over the production page's reads and address keys. The
 * selection as the headline, one row of controls, the pinned bar with the answer's form, four figures, the axis
 * tabs, the years, one source line. Live reads; every figure a count of the published layer.
 */

type Move = (next: Question2) => void

/** The question and the way to change it: every control writes the address. */
function useQuestion2(): readonly [Question2, Move] {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const move: Move = (next) =>
    void navigate({
      to: '.',
      search: (previous: Record<string, unknown>) => {
        const out: Record<string, unknown> = { ...previous }
        for (const [key, value] of Object.entries(searchOfQuestion2(next))) {
          if (value === undefined) delete out[key]
          else out[key] = value
        }
        return out
      },
      replace: false,
      resetScroll: false,
    })
  return [readQuestion2(search), move] as const
}

/**
 * The limits the layer discloses, in plain words; behind the marker and in the source line. The issue ids stay
 * out of the page (the tracker is private): LEG-X3AV, LEG-Z3MP, LEG-7TA6 and LEG-8M38, LEG-PDYY and LEG-F7RR,
 * in this order.
 */
const DISCLOSED_LIMITS: readonly string[] = [
  'Consolidările Portalului sunt neoficiale, iar Portalul alege ce acte consolidează.',
  'Versiunile mai noi din Portal nu sunt toate servite aici.',
  'O parte din actele publicate nu sunt încă în corpus, iar unele acte păstrează un text mai vechi.',
  '„Tip nerecunoscut” înseamnă acte fără tip declarat în sursă. Patru legi care sunt coduri apar „neîncadrate” la ce fac.',
]

export function AnalysisPage2() {
  const [q, move] = useQuestion2()
  const [sheet, setSheet] = useState(false)
  const { i18n } = useLingui()
  const { measuredAt } = useLegislationFrontier('corpus')
  const head = useLegalAnalytics('head', {})
  const summary = useLegalAnalytics('summary', filterArgs2(q))
  // every year of the selection, the period aside: the band draws them all and marks the chosen ones
  const years = useLegalAnalytics('series', { ...filterArgsEveryYear(q), lens: 'felul' })
  const h = head.data?.data
  const s = summary.data?.data
  const refused = head.error instanceof LegalAnalyticsError && head.error.kind === 'unavailable'
  // The year the data stops in: its bar is a part of a year, and says until when.
  const lastYear = h?.years.max ?? null
  const partial =
    measuredAt && lastYear !== null && Number(measuredAt.slice(0, 4)) === lastYear && measuredAt.slice(5, 10) !== '12-31'
      ? { year: lastYear, label: t`${String(lastYear)}: până pe ${formatLegalDate(measuredAt, i18n.locale)}` }
      : null
  const warnings: string[] = []
  if (q.an && years.data && years.data.data.unknownYear > 0) warnings.push(t`Perioada lasă deoparte ${fmt(years.data.data.unknownYear)} acte fără an din această selecție.`)
  if (q.an && partial && q.an.to >= partial.year) warnings.push(t`${String(partial.year)} e un an început: datele merg până pe ${formatLegalDate(measuredAt ?? '', i18n.locale)}.`)
  const notes = [...analyticsNotes(h, q.populatie), ...DISCLOSED_LIMITS]
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      <Head q={q} move={move} head={h} measuredAt={measuredAt} locale={i18n.locale} warnings={warnings} notes={notes} onFilters={() => setSheet(true)} />
      <ModeBar q={q} move={move} />
      {refused ? (
        <RuledFrame className="py-10">
          <AnalyticsProblem error={LEGAL_ANALYTICS_UNAVAILABLE} />
        </RuledFrame>
      ) : (
        <>
          <Figures summary={s} error={summary.error} series={years.data?.data} q={q} />
          <section className="border-b" aria-label={t`Răspunsul`}>
            <RuledFrame className="py-10 sm:py-14">
              {s && s.total === 0 ? (
                <p className="text-sm text-muted-foreground" role="status">
                  {t`Niciun act nu se potrivește cu această întrebare. Scoate un filtru.`}
                </p>
              ) : (
                <Answer q={q} move={move} head={h} lastYearNote={partial} />
              )}
            </RuledFrame>
          </section>
          {/* In time, the answer is the years already. */}
          {isDataTab(q.vedere) && q.forma === 'timp' ? null : <YearsBand q={q} move={move} series={years.data?.data} error={years.error} partial={partial} lastYear={lastYear} />}
        </>
      )}
      <RuledFrame className="py-8">
        <SourceLine head={h} locale={i18n.locale} notes={notes} />
      </RuledFrame>
      {h ? <FilterSheet2 q={q} move={move} open={sheet} onOpenChange={setSheet} head={h} /> : null}
    </div>
  )
}

// ──────────────────────────────────────────────────────────────── the head ──

function Head({
  q,
  move,
  head,
  measuredAt,
  locale,
  warnings,
  notes,
  onFilters,
}: {
  readonly q: Question2
  readonly move: Move
  readonly head: LegalAnalyticsHead | undefined
  readonly measuredAt: string | null
  readonly locale: string
  readonly warnings: readonly string[]
  readonly notes: readonly string[]
  readonly onFilters: () => void
}) {
  const plain = sentenceOf(q)
  return (
    <section className="relative border-b" aria-labelledby="legal-analytics-title">
      <TwoLayerLattice idPrefix="legal-analytics" />
      <RuledFrame className="py-10 sm:py-12 lg:py-14">
        <CornerTicks />
        <div className="flex items-center justify-between gap-4">
          <MonoLabel className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <Link to="/legislation" className="group inline-flex items-center gap-1.5 hover:text-foreground">
              <ArrowLeft className="size-3 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              <span>{t`Legislație`}</span>
            </Link>
            <span className="hidden items-center gap-2 sm:flex">
              <span aria-hidden="true">/</span>
              <span>{t`Analize`}</span>
            </span>
          </MonoLabel>
          {measuredAt ? (
            <span className="text-right text-xs tabular-nums text-muted-foreground">
              <span className="whitespace-nowrap">{t`Date până la ${formatLegalDate(measuredAt, locale)}`}</span>
              <span className="hidden sm:inline"> · </span>
              <span className="block whitespace-nowrap sm:inline">{t`Portal Legislativ`}</span>
            </span>
          ) : null}
        </div>
        <div className="mt-4 @container sm:mt-6">
          <div className={HEADLINE_ROOM}>
            <h1 id="legal-analytics-title" aria-label={plain} className={cn(headlineSize(plain.length), 'text-balance break-words font-extrabold leading-[1.02] tracking-tighter text-foreground')}>
              {subjectOf(q)}
              {phrasesOf(q).map((phrase) => (
                <span key={phrase.field}>
                  {phrase.before}
                  <HeadlinePhrase text={phrase.text} removeLabel={t`Scoate „${phrase.text}”`} onOpen={onFilters} onRemove={() => move(withoutPhrase(q, phrase.field))} />
                </span>
              ))}
              {axisWords(q)}
            </h1>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
          <PeriodMenu q={q} move={move} head={head} />
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <AddFilter q={q} move={move} head={head} />
            <FiltersButton q={q} onClick={onFilters} />
            <QuestionsMenu move={move} />
            <CopyLink />
            <NotesMarker warnings={warnings} notes={notes} />
          </span>
        </div>
        {/* The crux on the head's bottom rule, where the bar begins. */}
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

// ────────────────────────────────────────────────────────────── the modes ──

const MODES: readonly { readonly form: Form; readonly label: string; readonly icon: LucideIcon }[] = [
  { form: 'clasament', label: 'Tabel', icon: Table2 },
  { form: 'timp', label: 'În timp', icon: ChartColumn },
  { form: 'grila', label: 'Încrucișat', icon: Grid3x3 },
]

/** The pinned bar: the selection at the left, how the answer is shown at the right. */
function ModeBar({ q, move }: { readonly q: Question2; readonly move: Move }) {
  // a tab that names acts (the links, the acts) is a table; a chart of it is the first data tab's
  const shown: Form = isDataTab(q.vedere) ? q.forma : 'clasament'
  return (
    <nav aria-label={t`Cum se arată răspunsul`} className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <RuledFrame className="flex items-center gap-6 overflow-x-auto py-0">
        <span className="hidden min-w-0 truncate py-3 text-sm font-semibold text-foreground md:block md:max-w-xl">{sentenceOf(q)}</span>
        <ol className="flex shrink-0 gap-6 md:ml-auto">
          {MODES.map((mode) => {
            const Icon = mode.icon
            const active = shown === mode.form
            return (
              <li key={mode.form}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => move({ ...q, forma: mode.form, vedere: isDataTab(q.vedere) || mode.form === 'clasament' ? q.vedere : 'felul' })}
                  className={cn('flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 text-sm leading-tight transition-colors', active ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
                >
                  <Icon className={cn('size-4 shrink-0', active && 'text-primary')} aria-hidden="true" />
                  {mode.label}
                </button>
              </li>
            )
          })}
        </ol>
      </RuledFrame>
    </nav>
  )
}

// ──────────────────────────────────────────────────────────── the figures ──

type FigureCell = { readonly key: string; readonly value: string | null; readonly label: string; readonly detail?: string | undefined }

/** Four bare figures, true of the selection. */
function Figures({
  summary,
  error,
  series,
  q,
}: {
  readonly summary: LegalAnalyticsSummary | undefined
  readonly error: unknown
  readonly series: LegalAnalyticsSeries | undefined
  readonly q: Question2
}) {
  const s = summary
  // the fullest year among the selection's own years: the band's read, cut to the period
  const bars = series ? yearBars(series.years, q.an?.from ?? (series.years[0]?.year ?? 0), q.an?.to ?? (series.years[series.years.length - 1]?.year ?? 0)) : null
  const fullest = bars ? fullestYear(bars) : null
  const rules = s?.felul.find((r) => r.key === 'rule-making')?.acts ?? 0
  const cells: readonly FigureCell[] = [
    // the denominator is the answer's own population, never the head's total
    { key: 'acts', value: s ? fmt(s.total) : null, label: t`acte`, detail: s && s.total !== s.population ? (q.populatie === 'stoc' ? t`din ${fmt(s.population)} din legislația așa cum este` : t`din ${fmt(s.population)} publicate`) : undefined },
    { key: 'year', value: series ? (fullest ? String(fullest.year) : '—') : null, label: t`anul cu cele mai multe`, detail: fullest ? t`${fmt(fullest.acts)} acte` : undefined },
    {
      key: 'rules',
      value: s ? shareText(rules, s.total) : null,
      // firm placements only: the uncertain ones may set rules too, so the share is a floor (legislation session, 8 December)
      label: t`stabilesc reguli (încadrate ferm)`,
      detail: s && s.total > 0 && q.populatie === 'flux' ? t`${shareText(s.uncertain, s.total)} încadrare nesigură · ${shareText(s.unplaced, s.total)} neîncadrate` : undefined,
    },
    { key: 'versions', value: s ? shareText(s.withVersions, s.total) : null, label: t`au versiuni consolidate`, detail: s ? t`${fmt(s.withVersions)} acte` : undefined },
  ]
  return (
    <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
      <RuledFrame>
        {error ? (
          <div className="py-6">
            <AnalyticsProblem error={error} />
          </div>
        ) : (
          <dl className="grid grid-cols-2 lg:grid-cols-4">
            {cells.map((cell, index) => (
              <div key={cell.key} className={cn('flex flex-col px-5 py-6 sm:py-7', index % 2 === 1 && 'border-l', index >= 2 && 'border-t lg:border-t-0', index >= 1 && 'lg:border-l')}>
                <dt className="order-2 mt-2.5">
                  <MonoLabel className="block leading-relaxed text-foreground">{cell.label}</MonoLabel>
                  {cell.detail ? <span className="mt-1 block text-xs text-muted-foreground">{cell.detail}</span> : null}
                </dt>
                <dd className="order-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground sm:text-4xl">
                  {cell.value === null ? <span className="inline-block h-9 w-28 animate-pulse rounded-sm bg-muted align-middle" /> : cell.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </RuledFrame>
    </section>
  )
}

// ────────────────────────────────────────────────────────────── the years ──

/**
 * The selection's acts a year, under every answer: from 1990 unless the reader asks for every year, the chosen
 * period dark, the year the data stops in dashed and named. A click on a year asks the same question of that
 * year; on the chosen year, of every year again.
 */
function YearsBand({
  q,
  move,
  series,
  error,
  partial,
  lastYear,
}: {
  readonly q: Question2
  readonly move: Move
  readonly series: LegalAnalyticsSeries | undefined
  readonly error: unknown
  readonly partial: { readonly year: number; readonly label: string } | null
  /** The layer's last year: the axis runs to it even when the selection stops earlier. */
  readonly lastYear: number | null
}) {
  const [every, setEvery] = useState(false)
  const [hover, setHover] = useState<YearBar | null>(null)
  if (error) {
    return (
      <section className="border-b">
        <RuledFrame className="py-10">
          <AnalyticsProblem error={error} />
        </RuledFrame>
      </section>
    )
  }
  if (!series) {
    return (
      <section className="border-b" aria-hidden="true">
        <RuledFrame className="py-10">
          <div className="h-40 animate-pulse bg-muted/40" />
        </RuledFrame>
      </section>
    )
  }
  const served = series.years
  const firstServed = served[0]?.year
  const lastServed = served[served.length - 1]?.year
  if (firstServed === undefined || lastServed === undefined) return null
  // One axis for every question: from 1990 to the layer's last year. It opens earlier on a chosen period that
  // starts earlier (never before the selection's first act), and on every year when the reader asks.
  const from = every ? Math.min(firstServed, BAND_FIRST_YEAR) : Math.min(BAND_FIRST_YEAR, Math.max(q.an?.from ?? BAND_FIRST_YEAR, firstServed))
  const to = Math.max(lastServed, lastYear ?? lastServed)
  const bars = yearBars(served, from, to)
  const max = Math.max(1, ...bars.map((bar) => bar.acts))
  const outside = actsOutside(served, from, to)
  const chosen = (year: number) => q.an !== null && year >= q.an.from && year <= q.an.to
  const single = q.an !== null && q.an.from === q.an.to ? q.an.from : null
  const labelEvery = bars.length > 24 ? 5 : bars.length > 12 ? 2 : 1
  const shown = hover ?? (single !== null ? (bars.find((bar) => bar.year === single) ?? null) : null)
  return (
    <section className="border-b" aria-labelledby="legal-analytics-years">
      <RuledFrame className="py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <MonoLabel id="legal-analytics-years" className="block text-muted-foreground">
            {t`Actele selecției pe ani`}
          </MonoLabel>
          <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {shown ? t`${String(shown.year)} · ${fmt(shown.acts)} acte` : t`Alege un an pentru a-l citi singur.`}
          </p>
        </div>
        <ol className="mt-4 flex h-36 items-end gap-px sm:gap-1">
          {bars.map((bar) => {
            const on = chosen(bar.year)
            const part = partial?.year === bar.year
            const label = part && partial ? `${fmt(bar.acts)} ${t`acte`} · ${partial.label}` : `${String(bar.year)}: ${fmt(bar.acts)} ${t`acte`}`
            return (
              <li key={bar.year} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <button
                  type="button"
                  aria-pressed={on}
                  aria-label={label}
                  title={label}
                  onMouseEnter={() => setHover(bar)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(bar)}
                  onBlur={() => setHover(null)}
                  onClick={() => move({ ...q, an: single === bar.year ? null : { from: bar.year, to: bar.year } })}
                  className="flex h-full w-full flex-col justify-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className={cn('block w-full', on || q.an === null ? (on ? 'bg-primary' : 'bg-primary/45 hover:bg-primary/70') : 'bg-primary/20 hover:bg-primary/45', part && 'outline-dashed outline-1 -outline-offset-1 outline-foreground/60')}
                    style={{ height: `${bar.acts > 0 ? Math.max((bar.acts / max) * 100, 1.5) : 0}%` }}
                  />
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-1.5 flex gap-px text-xs tabular-nums text-muted-foreground sm:gap-1" aria-hidden="true">
          {bars.map((bar, j) => (
            <span key={bar.year} className={cn('min-w-0 flex-1 overflow-visible whitespace-nowrap text-center', chosen(bar.year) && 'font-semibold text-foreground')}>
              {/* the last year is always named; a label too near it would run into it */}
              {j === bars.length - 1 || (bar.year % labelEvery === 0 && !(labelEvery > 1 && bars.length - 1 - j < 3)) ? `'${String(bar.year).slice(2)}` : ''}
            </span>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {partial && bars.some((bar) => bar.year === partial.year) ? `${partial.label}. ` : null}
          {outside > 0 ? t`${fmt(outside)} acte dinainte de ${String(from)} nu sunt pe grafic.` : null} {series.unknownYear > 0 ? t`${fmt(series.unknownYear)} acte fără an nu sunt pe grafic.` : null}{' '}
          {firstServed < BAND_FIRST_YEAR ? (
            <button type="button" onClick={() => setEvery(!every)} className="min-h-11 underline underline-offset-4 hover:text-foreground sm:min-h-0">
              {every ? t`Arată din ${String(BAND_FIRST_YEAR)}` : t`Arată toți anii, din ${String(firstServed)}`}
            </button>
          ) : null}
        </p>
      </RuledFrame>
    </section>
  )
}

// ───────────────────────────────────────────────────────────── the source ──

/** One source line; how the figures are read, with every disclosed limit, behind „Cum am citit cifrele". */
function SourceLine({ head, locale, notes }: { readonly head: LegalAnalyticsHead | undefined; readonly locale: string; readonly notes: readonly string[] }) {
  return (
    <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span>{t`Surse: Portalul Legislativ și Monitorul Oficial`}</span>
      {head ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{t`stratul de analiză ${head.layer.layerId}, calculat pe ${formatLegalDate(head.layer.builtAt, locale)}`}</span>
        </>
      ) : null}
      <span aria-hidden="true">·</span>
      <Popover>
        <PopoverTrigger className="min-h-11 underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">{t`Cum am citit cifrele`}</PopoverTrigger>
        <PopoverContent align="start" className="max-h-[min(70vh,var(--radix-popover-content-available-height))] w-[min(92vw,34rem)] space-y-2 overflow-y-auto text-sm text-muted-foreground">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </PopoverContent>
      </Popover>
    </footer>
  )
}
