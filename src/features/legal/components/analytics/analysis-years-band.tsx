import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsSeries } from '@/schemas/legal-analytics'
import type { Question } from '../../lib/analytics-question'
import type { Move } from '../../lib/analytics-view'
import { BAND_FIRST_YEAR, actsAfter, actsBefore, actsCount, bandWindow, yearBars, type YearBar } from '../../lib/analytics-years-band'
import { AnalyticsProblem } from './analytics-notes'

/** The layer's last year when it is in progress, and its note: its bar is a part of a year. */
export type PartialYear = { readonly year: number; readonly label: string }

/**
 * The selection's acts a year, under every answer: from 1990 unless the reader asks for every year, the chosen
 * period dark, the layer's year in progress dashed and named. A click on a year asks the same question of that
 * year; on the chosen year, of every year again. An empty selection keeps its axis.
 */
export function AnalysisYearsBand({
  q,
  move,
  series,
  error,
  partial,
  lastYear,
}: {
  readonly q: Question
  readonly move: Move
  readonly series: LegalAnalyticsSeries | undefined
  readonly error: unknown
  readonly partial: PartialYear | null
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
  const { from, to } = bandWindow({ served, period: q.an, every, lastYear })
  const bars = yearBars(served, from, to)
  const max = Math.max(1, ...bars.map((bar) => bar.acts))
  const before = actsBefore(served, from)
  const after = actsAfter(served, to)
  const earlier = actsCount(before)
  const later = actsCount(after)
  const start = String(from)
  const end = String(to)
  const undated = actsCount(series.unknownYear)
  const chosen = (year: number) => q.an !== null && year >= q.an.from && year <= q.an.to
  const single = q.an !== null && q.an.from === q.an.to ? q.an.from : null
  const labelEvery = bars.length > 24 ? 5 : bars.length > 12 ? 2 : 1
  const shown = hover ?? (single !== null ? (bars.find((bar) => bar.year === single) ?? null) : null)
  // a bar's words, for its label, its tooltip and the readout above the bars
  const label = (bar: YearBar) => {
    const acts = actsCount(bar.acts)
    const year = String(bar.year)
    if (partial?.year !== bar.year) return t`${year}: ${acts}`
    const until = partial.label
    return t`${acts} · ${until}`
  }
  return (
    <section className="border-b" aria-labelledby="legal-analytics-years">
      <RuledFrame className="py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <MonoLabel id="legal-analytics-years" className="block text-muted-foreground">
            {t`Actele selecției pe ani`}
          </MonoLabel>
          <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {shown ? label(shown) : t`Alege un an pentru a-l citi singur.`}
          </p>
        </div>
        <ol className="mt-4 flex h-36 items-end gap-px sm:gap-1">
          {bars.map((bar) => {
            const on = chosen(bar.year)
            const part = partial?.year === bar.year
            const text = label(bar)
            return (
              <li key={bar.year} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <button
                  type="button"
                  aria-pressed={on}
                  title={text}
                  onMouseEnter={() => setHover(bar)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(bar)}
                  onBlur={() => setHover(null)}
                  onClick={() => move({ ...q, an: single === bar.year ? null : { from: bar.year, to: bar.year } })}
                  className="flex h-full w-full flex-col justify-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="sr-only">{text}</span>
                  <span
                    aria-hidden="true"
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
          {before > 0 ? t`${earlier} dinainte de ${start} nu sunt pe grafic.` : null} {after > 0 ? t`${later} cu un an după ${end} nu sunt pe grafic.` : null}{' '}
          {series.unknownYear > 0 ? t`${undated} fără an nu sunt pe grafic.` : null}{' '}
          {firstServed !== undefined && firstServed < BAND_FIRST_YEAR ? (
            <button type="button" onClick={() => setEvery(!every)} className="min-h-11 underline underline-offset-4 hover:text-foreground sm:min-h-0">
              {every ? t`Arată din ${String(BAND_FIRST_YEAR)}` : t`Arată toți anii, din ${String(firstServed)}`}
            </button>
          ) : null}
        </p>
      </RuledFrame>
    </section>
  )
}
