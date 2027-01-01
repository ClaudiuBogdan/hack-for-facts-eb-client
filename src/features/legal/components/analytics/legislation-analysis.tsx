import { useEffect, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { useQueryClient } from '@tanstack/react-query'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsSeries, LegalAnalyticsSummary } from '@/schemas/legal-analytics'
import { LEGAL_ANALYTICS_UNAVAILABLE, LegalAnalyticsError } from '../../api/legal-analytics-api'
import { useLegalAnalytics } from '../../hooks/use-legislation-analytics'
import { fmt, pctOf } from '../../lib/analytics-format'
import { analyticsNotes, disclosedLimits } from '../../lib/analytics-notes-text'
import { chartRead, filterArgs, isDataLens, yearsRead, type Question } from '../../lib/analytics-question'
import { sentenceOf } from '../../lib/analytics-sentence'
import { useQuestion } from '../../lib/analytics-view'
import { actsCount, fullestYear, incompleteYear, yearBars } from '../../lib/analytics-years-band'
import { formatLegalDate } from '../../lib/legal-format'
import { AnalysisAnswer } from './analysis-answer'
import { AnalysisFilterSheet } from './analysis-filter-sheet'
import { AnalysisHead } from './analysis-head'
import { AnalysisModeBar } from './analysis-mode-bar'
import { AnalysisSource } from './analysis-source'
import { AnalysisYearsBand, type PartialYear } from './analysis-years-band'
import { AnalyticsProblem } from './analytics-notes'

// The links view lives in its own module (the answer's tabs read it); it is the page's to export.
export { LinkCounts, LinksView } from './analysis-links'

/**
 * Answers of one page must come from one layer: if two of them differ (a layer was published while the page
 * loaded), every analytics read is made again.
 */
function useOneLayer(layers: readonly (string | undefined)[]) {
  const client = useQueryClient()
  const known = layers.filter((l): l is string => l !== undefined)
  const mixed = new Set(known).size > 1
  useEffect(() => {
    if (mixed) void client.invalidateQueries({ queryKey: ['legal', 'analytics'] })
  }, [mixed, client])
}

/**
 * `/legislation/analytics` (spec docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md): the
 * companies and procurement analysis pages' shape over the question's reads and address keys. The selection as the
 * headline, one row of controls, the pinned bar with the answer's form, four figures, the axis tabs, the years, one
 * source line. Every figure is a count of the published insights layer; the page computes the shares over the
 * denominator the same answer carries. The head, the summary, the tab's chart and the years are the reads the route
 * loader seeds, so the server renders them whole.
 */
export function LegislationAnalysis({
  unavailable = false,
}: {
  /** The server's analytics read was refused with 503: the panel renders until a read succeeds. */
  readonly unavailable?: boolean
}) {
  const [q, move] = useQuestion()
  const [sheet, setSheet] = useState(false)
  const { i18n } = useLingui()
  const head = useLegalAnalytics('head', {})
  const summary = useLegalAnalytics('summary', filterArgs(q))
  // every year of the selection, the period aside: the band draws them all and marks the chosen ones
  const years = useLegalAnalytics(...yearsRead(q))
  // the tab's table, the same query the answer reads: its layer is the one the source line and the file name
  const chart = chartRead(q)
  const table = useLegalAnalytics(chart?.[0] ?? 'breakdown', chart?.[1] ?? {}, chart !== null)
  useOneLayer([head.data?.layer.layerId, summary.data?.layer.layerId, years.data?.layer.layerId, chart ? table.data?.layer.layerId : undefined])
  // The filters return the focus to the control that opened them, or to „Filtre" when that control is gone (a
  // phrase whose filter was removed).
  const opener = useRef<HTMLElement | null>(null)
  const filtersButton = useRef<HTMLButtonElement>(null)
  const openFilters = () => {
    // the sheet needs the head: nothing opens it before (and so nothing opens it unasked once the head arrives)
    if (!h) return
    // a clicked button is not focused in Safari: the page itself had the focus, so „Filtre" gets it back
    const focused = document.activeElement
    opener.current = focused instanceof HTMLElement && focused !== document.body ? focused : null
    setSheet(true)
  }
  const returnFocus = (event: Event) => {
    event.preventDefault()
    const back = opener.current?.isConnected ? opener.current : filtersButton.current
    back?.focus()
  }
  useClientDocumentTitle(`${sentenceOf(q)} — Transparenta.eu`)
  const h = head.data?.data
  const s = summary.data?.data
  // No layer published yet (503): one calm panel under the question, on the server too, until a browser read
  // succeeds. Any other failure of the head is said beside the controls; the bands that answered stay.
  const refused = (head.error instanceof LegalAnalyticsError && head.error.kind === 'unavailable') || (unavailable && !h)
  // The figures are the layer's: dated by the day it was computed (the seeded head), never by the corpus, which may
  // be loaded past the layer. The year of the corpus it was computed on is incomplete, whatever the calendar says
  // (`incompleteYear`): its bar is a part of a year, and says so.
  // Every answer carries its layer: with no head, the years that did answer still say which one is a part.
  const layer = h?.layer ?? years.data?.layer
  const corpusYear = Number(layer?.releaseBuiltAt.slice(0, 4) ?? 0)
  const lastYear = h?.years.max ?? years.data?.data.years.find((row) => row.year === corpusYear)?.year ?? null
  const computed = layer ? formatLegalDate(layer.builtAt, i18n.locale) : ''
  const incomplete = layer ? incompleteYear(lastYear, layer.releaseBuiltAt) : null
  const year = incomplete === null ? '' : String(incomplete)
  const partial: PartialYear | null = incomplete === null ? null : { year: incomplete, label: t`${year}: an incomplet (strat calculat pe ${computed})` }
  const warnings: string[] = []
  const undated = years.data?.data.unknownYear ?? 0
  const undatedActs = actsCount(undated)
  if (q.an && undated > 0) warnings.push(t`Perioada lasă deoparte ${undatedActs} fără număr sau an din această selecție.`)
  if (q.an && partial && q.an.from <= partial.year && partial.year <= q.an.to) warnings.push(t`${year} e un an incomplet (strat calculat pe ${computed}).`)
  const notes = [...analyticsNotes(h, q.populatie), ...disclosedLimits(h?.rules['felul'])]
  return (
    // Clip, not hide: the crux marks overhang the frame, and a hidden overflow would unstick the bar.
    <div className="relative w-full overflow-x-clip bg-background">
      <AnalysisHead q={q} move={move} head={h} headError={refused ? null : head.error} locale={i18n.locale} warnings={warnings} notes={notes} onFilters={openFilters} filtersRef={filtersButton} />
      <AnalysisModeBar q={q} move={move} />
      {refused ? (
        <RuledFrame className="py-10">
          <AnalyticsProblem error={LEGAL_ANALYTICS_UNAVAILABLE} />
        </RuledFrame>
      ) : (
        <>
          <Figures summary={s} error={summary.error} series={years.data?.data} seriesError={years.error} q={q} />
          <section className="border-b" aria-label={t`Răspunsul`}>
            <RuledFrame className="py-10 sm:py-14">
              {s && s.total === 0 ? (
                // An empty selection has no shares: said in words, never as 0,0%.
                <p className="text-sm text-muted-foreground" role="status">
                  {t`Niciun act nu se potrivește cu această întrebare. Scoate un filtru.`}
                </p>
              ) : (
                <AnalysisAnswer q={q} move={move} head={h} lastYearNote={partial} />
              )}
            </RuledFrame>
          </section>
          {/* In time, the answer is the years already. */}
          {isDataLens(q.vedere) && q.forma === 'timp' ? null : <AnalysisYearsBand q={q} move={move} series={years.data?.data} error={years.error} partial={partial} lastYear={lastYear} />}
        </>
      )}
      <RuledFrame className="py-8">
        <AnalysisSource head={h} locale={i18n.locale} notes={notes} />
      </RuledFrame>
      {h ? <AnalysisFilterSheet q={q} move={move} open={sheet} onOpenChange={setSheet} onCloseAutoFocus={returnFocus} head={h} /> : null}
    </div>
  )
}

type FigureCell = { readonly key: string; readonly value: string | null; readonly label: string; readonly detail?: string | undefined }

/**
 * Four bare figures, true of the selection: its acts, its fullest year, the share that sets rules (firm
 * placements only: the uncertain ones may set rules too, so the share is a floor) and the share with consolidated
 * versions. Each share over the total of the answer it comes from; an empty selection has a dash, never 0,0%.
 */
function Figures({
  summary,
  error,
  series,
  seriesError,
  q,
}: {
  readonly summary: LegalAnalyticsSummary | undefined
  readonly error: unknown
  readonly series: LegalAnalyticsSeries | undefined
  /** The years read failed: the fullest year is not known, said with a dash, not a loading bar. */
  readonly seriesError: unknown
  readonly q: Question
}) {
  const s = summary
  // the fullest year among the selection's own years: the band's read, cut to the period
  const bars = series ? yearBars(series.years, q.an?.from ?? series.years[0]?.year ?? 0, q.an?.to ?? series.years[series.years.length - 1]?.year ?? 0) : null
  const fullest = bars ? fullestYear(bars) : null
  const rules = s?.felul.find((r) => r.key === 'rule-making')?.acts ?? 0
  const population = s ? fmt(s.population) : ''
  const cells: readonly FigureCell[] = [
    // the denominator is the answer's own population, never the head's total
    {
      key: 'acts',
      value: s ? fmt(s.total) : null,
      label: t`acte`,
      detail: s && s.total !== s.population ? (q.populatie === 'stoc' ? t`din ${population} din legislația așa cum este` : t`din ${population} publicate`) : undefined,
    },
    { key: 'year', value: series ? (fullest ? String(fullest.year) : '—') : seriesError ? '—' : null, label: t`anul cu cele mai multe`, detail: fullest ? actsCount(fullest.acts) : undefined },
    {
      key: 'rules',
      value: s ? pctOf(rules, s.total) : null,
      label: t`stabilesc reguli (încadrate ferm)`,
      // the stock holds neither uncertain nor unplaced acts: no line there
      detail: s && s.total > 0 && q.populatie === 'flux' ? t`${pctOf(s.uncertain, s.total)} încadrare nesigură · ${pctOf(s.unplaced, s.total)} neîncadrate` : undefined,
    },
    { key: 'versions', value: s ? pctOf(s.withVersions, s.total) : null, label: t`au versiuni consolidate`, detail: s ? actsCount(s.withVersions) : undefined },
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
              <div key={cell.key} data-testid={`analysis-figure-${cell.key}`} className={cn('flex flex-col px-5 py-6 sm:py-7', index % 2 === 1 && 'border-l', index >= 2 && 'border-t lg:border-t-0', index >= 1 && 'lg:border-l')}>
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
