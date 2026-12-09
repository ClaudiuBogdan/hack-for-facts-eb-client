import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { parliamentBillsQuery } from '@/features/parliament/hooks/parliament-hub-queries'
import { useParliamentBillActivity } from '@/features/parliament/hooks/use-parliament-data'
import { formatParliamentTotal } from '@/features/parliament/lib/list-surface-theme'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import { StageMark } from './tab-proiecte.filters'
import { STAGE_LABEL, STAGE_MEANING, STAGES, toBillsSearch, type BillsPatch, type BillsQuestion, type BillStage } from './tab-proiecte.model'
import { useTabSearch } from './tabs.shared'

/**
 * The two figures a variant may stand its list under. Both are reads the API already serves; neither walks a list.
 *
 * - `StageTiles`: how many bills are in each of the API's five stages, for the search and filters as they stand.
 *   Six reads of one row each (`parliamentBills`, `pageSize: 1`), for the `total` alone.
 * - `MonthStrip`: bills by the month of their last published step, for one year (`parliamentBillActivity`, the read
 *   behind today's main-page heat map).
 */

type Change = (patch: BillsPatch) => void

const ACTIVE = 'border-primary bg-primary/5'

// ───────────────────────────────────────────────────────── stage tiles ──

/**
 * The stages as six tiles with their counts: the page's summary and its first filter at once. A total past 10,000
 * is an estimate and is said so ("peste 10.000"); a count that failed to load is a dash, never a zero.
 */
export function StageTiles({ question, onChange, className }: { readonly question: BillsQuestion; readonly onChange: Change; readonly className?: string }) {
  const options: readonly (BillStage | undefined)[] = [undefined, ...STAGES]
  const counts = useQueries({ queries: options.map((stage) => parliamentBillsQuery(toBillsSearch({ ...question, stage, sort: 'updated_desc' }, 1, 1))) })
  return (
    <div role="group" aria-label="Stadiu" className={cn('grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6', className)}>
      {options.map((stage, index) => {
        const count = counts[index]
        const pressed = question.stage === stage
        return (
          <button
            key={stage ?? 'all'}
            type="button"
            aria-pressed={pressed}
            title={stage ? `${STAGE_LABEL[stage]}: ${STAGE_MEANING[stage]}` : undefined}
            onClick={() => onChange({ stage })}
            className={cn('flex min-h-11 items-center justify-between gap-1.5 border bg-background px-2 text-left text-sm transition-colors hover:bg-muted sm:px-2.5', pressed && ACTIVE)}
          >
            <span className={cn('flex min-w-0 items-center gap-1.5 sm:gap-2', pressed && 'font-semibold')}>
              {stage ? <StageMark stage={stage} /> : null}
              <span className="truncate">{stage ? STAGE_LABEL[stage] : 'Toate'}</span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
              {count.data ? (
                formatParliamentTotal(count.data.total, count.data.totalEstimated)
              ) : count.isError ? (
                <>
                  <span aria-hidden="true">—</span>
                  <span className="sr-only">număr neîncărcat</span>
                </>
              ) : (
                <span aria-hidden="true" className="inline-block h-[0.8em] w-10 animate-pulse rounded-sm bg-muted align-middle" />
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ───────────────────────────────────────────────────────── month strip ──

const MONTH_SHORT = new Intl.DateTimeFormat('ro-RO', { month: 'short', timeZone: 'UTC' })
const MONTH_LONG = new Intl.DateTimeFormat('ro-RO', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const MONTHS = Array.from({ length: 12 }, (_, index) => index)

function monthBounds(year: number, month: number): { readonly from: string; readonly to: string } {
  const mm = String(month + 1).padStart(2, '0')
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return { from: `${String(year)}-${mm}-01`, to: `${String(year)}-${mm}-${String(lastDay).padStart(2, '0')}` }
}

const STEP_BUTTON = 'flex size-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30 sm:size-9'

/**
 * One year of bills by the month of their last published step: twelve bars, each a filter for its month (a second
 * click clears it), with a year stepper over the years the API has.
 *
 * What the bars count is said in the title and behind the marker: every bill, counted once, in the month of its
 * last step. Today's hook takes no filter, so the bars do not follow the stage or initiator filters; the API's
 * field does take one (the RATIONALE says what the real page would pass).
 */
export function MonthStrip({ question, onChange, className }: { readonly question: BillsQuestion; readonly onChange: Change; readonly className?: string }) {
  const navigate = useNavigate()
  const search = useTabSearch()
  // Read once, on the first render: the same year on the server and in the browser, except in the minute a year turns.
  const [thisYear] = useState(() => new Date().getUTCFullYear())
  const asked = Number(search.an)
  const filtered = question.from ? Number(question.from.slice(0, 4)) : undefined
  const year = Number.isInteger(asked) && asked > 1900 ? asked : (filtered ?? thisYear)
  const { data, isLoading, isError, refetch } = useParliamentBillActivity(year)

  const totals = MONTHS.map(() => 0)
  for (const day of data?.days ?? []) totals[Number(day.date.slice(5, 7)) - 1] += day.total
  const max = Math.max(1, ...totals)
  const years = data?.availableYears ?? []
  const canStep = (target: number) => (years.length > 0 ? years.includes(target) : target <= thisYear)
  // The key is dropped when the target is the year the strip shows without it (the filter's year, else this year).
  const toYear = (target: number) => void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, an: target === (filtered ?? thisYear) ? undefined : target })) as never, replace: true, resetScroll: false })

  return (
    <section aria-label="Proiecte după luna ultimei etape" className={className}>
      {/* On a phone the year stepper takes its own line, under the title. */}
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className={HUB_CAPTION_CLASS}>Ultima etapă pe luni, toate proiectele</h2>
          <HubInfoNote label="Despre aceste numere">
            <p>Fiecare proiect este numărat o singură dată, în luna ultimei etape publicate. Când proiectul avansează, se mută în luna noii etape.</p>
            <p>Barele numără toate proiectele, oricare ar fi stadiul, inițiatorul sau căutarea de mai jos.</p>
          </HubInfoNote>
        </div>
        <div className="-ml-3 flex shrink-0 items-center sm:ml-0">
          <button type="button" aria-label={`Anul ${String(year - 1)}`} disabled={!canStep(year - 1)} onClick={() => toYear(year - 1)} className={STEP_BUTTON}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span className="min-w-10 text-center text-sm font-semibold tabular-nums text-foreground">{year}</span>
          <button type="button" aria-label={`Anul ${String(year + 1)}`} disabled={!canStep(year + 1)} onClick={() => toYear(year + 1)} className={STEP_BUTTON}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
      {isError ? (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-border/70 py-3 text-sm text-muted-foreground">
          <p>Numerele pe luni nu s-au încărcat. Lista de mai jos nu este afectată.</p>
          <button type="button" onClick={() => void refetch()} className="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 hover:underline sm:min-h-9">
            Încearcă din nou
          </button>
        </div>
      ) : data === null ? (
        // A `null` answer is "not served", not "nothing happened".
        <p className="mt-2 border-y border-border/70 py-3 text-sm text-muted-foreground">Numerele pe luni nu sunt servite pentru {year}.</p>
      ) : (
        <ol className="mt-2 grid grid-cols-6 gap-x-1 gap-y-1 sm:grid-cols-12" aria-busy={isLoading || undefined}>
          {MONTHS.map((month) => {
            const bounds = monthBounds(year, month)
            const pressed = question.from === bounds.from && question.to === bounds.to
            const total = totals[month]
            const date = new Date(Date.UTC(year, month, 1))
            return (
              <li key={month} className="min-w-0">
                <button
                  type="button"
                  aria-pressed={pressed}
                  aria-label={`${MONTH_LONG.format(date)}: ${data ? total.toLocaleString('ro-RO') : 'se încarcă'}`}
                  disabled={!data || total === 0}
                  onClick={() => onChange(pressed ? { from: undefined, to: undefined } : bounds)}
                  className={cn('group flex w-full min-w-0 flex-col items-stretch border border-transparent px-0.5 pb-1 pt-1.5 text-center transition-colors enabled:hover:bg-muted/60', pressed && ACTIVE)}
                >
                  <span aria-hidden="true" className="flex h-6 items-end sm:h-12">
                    {data ? (
                      <span className={cn('w-full', pressed ? 'bg-primary' : 'bg-primary/25 group-enabled:group-hover:bg-primary/40', total === 0 && 'bg-border')} style={{ height: total === 0 ? 1 : `${String(Math.max(4, (total / max) * 100))}%` }} />
                    ) : (
                      <span className="h-1/2 w-full animate-pulse rounded-sm bg-muted/60" />
                    )}
                  </span>
                  <span aria-hidden="true" className={cn('mt-1 text-xs tabular-nums', total === 0 ? 'text-muted-foreground/70' : 'font-medium text-foreground')}>
                    {data ? total.toLocaleString('ro-RO') : ' '}
                  </span>
                  <span aria-hidden="true" className="truncate text-[0.6875rem] leading-tight text-muted-foreground">
                    {MONTH_SHORT.format(date)}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
