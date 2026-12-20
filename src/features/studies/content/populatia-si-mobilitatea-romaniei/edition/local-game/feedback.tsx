import { Check, X } from 'lucide-react'
import { STUDY_DISPLAY } from '@/features/studies/components/study-theme'
import { Fort, Hundred, Housing, PopulationStrip } from './badges'
import { isCorrect, type Round } from './rounds'
import { count } from './territory'

export function Progress({
  rounds,
  answers,
  step,
}: {
  readonly rounds: readonly Round[]
  readonly answers: readonly string[]
  readonly step: number
}) {
  return (
    <div aria-hidden className="flex shrink-0 gap-1 @sm/round:gap-1.5">
      {rounds.map((r, i) => {
        const done = answers[i] !== undefined
        const won = done && isCorrect(r, answers[i])
        return (
          <span
            key={r.topic}
            className={
              'grid size-4 place-items-center rounded-[4px] @sm/round:size-5 ' +
              (done
                ? won
                  ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950'
                  : 'bg-amber-300 text-amber-950'
                : i === step
                  ? 'border-2 border-primary'
                  : 'bg-muted ring-1 ring-border ring-inset')
            }
          >
            {done ? (
              won ? (
                <Check size={13} strokeWidth={3} />
              ) : (
                <X size={12} strokeWidth={3} />
              )
            ) : i === step ? (
              <span className="size-1.5 rounded-[1px] bg-primary" />
            ) : null}
          </span>
        )
      })}
    </div>
  )
}

function Comparison({ round }: { readonly round: Round }) {
  const { bars, input } = round
  if (round.people !== undefined) return <Hundred people={round.people} bars={bars} />
  if (bars.length !== 2) return null
  if (input.kind === 'duel') {
    return (
      <dl className="space-y-2">
        {bars.map(([label, value], i) => (
          <div key={label} className="flex items-center justify-between gap-3">
            <dt className="flex min-w-0 items-center gap-2 text-sm font-medium @sm/round:text-base">
              <Fort small blue={i === 1} />
              <span className="[overflow-wrap:anywhere]">{label}</span>
            </dt>
            <dd className="text-lg font-semibold tracking-tight tabular-nums @sm/round:text-xl">{count(value)}</dd>
          </div>
        ))}
      </dl>
    )
  }
  const maximum = Math.max(bars[0][1], bars[1][1])
  return (
    <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-2 tabular-nums @sm/round:gap-x-5 @sm/round:gap-y-4">
      {bars.map(([year, value], i) => (
        <div key={year} className="col-span-full grid grid-cols-subgrid items-center">
          <dt className="text-sm font-semibold text-muted-foreground @sm/round:text-base">{year}</dt>
          <dd className="col-span-2 grid grid-cols-subgrid items-center text-right text-[clamp(1rem,5.6cqw,1.375rem)] leading-tight font-semibold tracking-tight">
            <PopulationStrip fraction={maximum ? value / maximum : 0} latest={i === 1} />
            {count(value)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Reveal({ round, answer }: { readonly round: Round; readonly answer: string }) {
  const correct = isCorrect(round, answer)
  const estimate = round.input.kind === 'estimate'
  const picked = estimate ? (Number(answer) > 0 ? '+' : '') + answer + '%' : answer
  const showAnswer = !correct || estimate
  const housing = round.illustration === 'housing'
  const result = round.people !== undefined ? '≈ ' + round.people + ' din 100' : housing ? round.input.correct : round.result
  return (
    <div className="flex grow flex-col gap-2 @xs/round:gap-3 @sm/round:gap-5">
      <div
        className={
          'grid overflow-hidden rounded-xl border-2 ' +
          (correct ? 'border-emerald-600 dark:border-emerald-500' : 'border-border') +
          (showAnswer ? ' @sm/round:grid-cols-[1.12fr_1fr]' : '')
        }
      >
        <div className="min-w-0 bg-emerald-50 px-3 py-2 @sm/round:p-4 dark:bg-emerald-500/10">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            <span className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-emerald-700 text-white dark:bg-emerald-400 dark:text-emerald-950">
              <Check size={14} strokeWidth={3} />
            </span>
            {correct ? (estimate ? 'Estimare bună!' : 'Răspuns corect!') : estimate ? 'Schimbarea reală' : 'Răspunsul corect'}
          </div>
          <h2
            className={
              'mt-1 text-[clamp(1.35rem,6.6cqw,2rem)] leading-[1.14] font-bold tracking-tight tabular-nums [overflow-wrap:anywhere] ' +
              STUDY_DISPLAY
            }
          >
            {result}
          </h2>
        </div>
        {showAnswer && (
          <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 border-t bg-muted/40 px-3 py-1.5 text-sm @sm/round:flex-col @sm/round:items-start @sm/round:justify-start @sm/round:border-t-0 @sm/round:border-l @sm/round:p-4">
            <span className="flex items-center gap-2 font-medium text-muted-foreground">
              {!correct && (
                <span className="grid size-5 shrink-0 place-items-center rounded-[4px] bg-amber-300 text-amber-950">
                  <X size={13} strokeWidth={3} />
                </span>
              )}
              {estimate ? 'Ai estimat' : 'Ai ales'}
            </span>
            <span className="font-semibold tabular-nums [overflow-wrap:anywhere] @sm/round:text-[clamp(1.125rem,5cqw,1.5rem)] @sm/round:leading-[1.5] @sm/round:tracking-tight">
              {picked}
            </span>
          </div>
        )}
      </div>
      <div className="my-auto space-y-2 @xs/round:space-y-3 @sm/round:space-y-5">
        {housing ? <Housing /> : <Comparison round={round} />}
        <p className="text-sm leading-5 text-pretty @md/round:text-base @md/round:leading-6">{round.explanation}</p>
      </div>
    </div>
  )
}
