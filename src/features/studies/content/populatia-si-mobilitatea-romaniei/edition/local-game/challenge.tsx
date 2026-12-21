import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, ChevronRight, Dice5, Lightbulb, Pause, Play, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { STUDY_DISPLAY } from '@/features/studies/components/study-theme'
import { Progress, Reveal } from './feedback'
import { Share } from '../layout'
import { SOURCES } from '../..'
import { useStudyLinks } from '../links'
import { Coin, Fort } from './badges'
import { Postcard } from './postcard'
import { isCorrect, roundsFor, type Round } from './rounds'
import { count, type Territory } from './territory'

const action =
  'h-auto min-h-12 rounded-xl px-5 py-2 text-base font-semibold shadow-[0_3px_0_0_var(--tw-shadow-color)] active:translate-y-0.5 active:shadow-none'
const primary = action + ' shadow-blue-950'

function Answers({ round, submit }: { readonly round: Round; readonly submit: (answer: string) => void }) {
  const [estimate, setEstimate] = useState(0)
  const { input } = round
  if (input.kind === 'estimate')
    return (
      <div className="space-y-2 @2xs/round:space-y-3 @md/round:space-y-4">
        <div className="text-center text-4xl font-bold tracking-tight tabular-nums @sm/round:text-5xl">
          {estimate > 0 ? '+' : ''}
          {estimate}%
          <p className="mt-1 text-xs font-medium tracking-normal text-muted-foreground @xs/round:text-sm">
            Estimare 2021 · {count(Math.round((input.base * (100 + estimate)) / 100))}
          </p>
        </div>
        <div>
          <input
            type="range"
            min={input.min}
            max={input.max}
            value={estimate}
            aria-label="Schimbarea estimată a populației"
            aria-valuetext={estimate + '%'}
            onChange={(e) => setEstimate(e.target.valueAsNumber)}
            className="block h-10 w-full cursor-pointer accent-primary"
          />
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1 text-xs font-medium tracking-tight @xs/round:text-sm @xs/round:tracking-normal">
            <span>{input.min}%</span>
            <span className="flex items-center justify-center gap-1 text-center text-balance text-muted-foreground @xs/round:gap-1.5 [&_svg]:size-4">
              <Coin />
              <span>
                <span className="sr-only">Marjă pentru o monedă · </span>±3 puncte procentuale
              </span>
            </span>
            <span className="text-right">+{input.max}%</span>
          </div>
        </div>
        <Button className={primary + ' w-full'} onClick={() => submit(String(estimate))}>
          Verifică estimarea <ArrowRight />
        </Button>
      </div>
    )
  return (
    <div
      className={
        input.kind === 'duel' ? 'relative grid grid-cols-2 gap-3' : 'grid gap-2.5 @md/round:gap-3 @2xl/article:@max-4xl/article:grid-cols-3'
      }
    >
      {input.kind === 'duel' && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 z-10 grid size-10 -translate-x-1/2 -translate-y-1/2 -rotate-12 place-items-center rounded-full border-2 border-background bg-foreground font-black text-background italic"
        >
          VS
        </span>
      )}
      {input.options.map((option, i) => (
        <button
          type="button"
          key={option}
          onClick={() => submit(option)}
          className={
            'group flex min-h-12 min-w-0 items-center gap-3 rounded-xl border-2 border-foreground/80 bg-background p-2 text-left text-xl @2xl/article:@max-4xl/article:flex-col @2xl/article:@max-4xl/article:text-base font-bold tracking-tight shadow-[0_3px_0_0] shadow-foreground/80 transition-colors hover:border-primary hover:bg-choropleth-1/50 hover:shadow-primary focus-visible:ring-4 focus-visible:ring-primary/40 active:translate-y-0.5 active:shadow-none @md/round:min-h-16 @md/round:gap-4 @md/round:px-4 ' +
            (input.kind === 'duel' ? 'flex-col justify-center gap-1 px-4 py-4 text-center text-base @md/round:py-7 @md/round:text-xl' : '')
          }
        >
          {input.kind === 'duel' ? (
            <Fort blue={i === 1} />
          ) : (
            <span
              className={
                'grid size-8 shrink-0 place-items-center rounded-lg border border-black/20 text-base font-extrabold text-slate-950 ' +
                ['bg-amber-300', 'bg-sky-300', 'bg-violet-300'][i]
              }
            >
              {'ABC'[i]}
            </span>
          )}
          <span className="min-w-0 [overflow-wrap:anywhere]">{option}</span>
          {input.kind !== 'duel' && (
            <ChevronRight className="ml-auto size-5 text-muted-foreground group-hover:text-primary @2xl/article:@max-4xl/article:hidden" />
          )}
        </button>
      ))}
    </div>
  )
}

export function Challenge({ area, onRandom }: { readonly area: Territory; readonly onRandom: () => void }) {
  const { url } = useStudyLinks()
  const [replay, setReplay] = useState(0)
  const [answers, setAnswers] = useState<string[]>([])
  const [step, setStep] = useState(0)
  const [hint, setHint] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const rounds = roundsFor(area, replay)
  const round = rounds[step]
  const source = round && SOURCES.find(({ id }) => id === round.sourceId)
  const answer = answers[step]
  const correct = answer === undefined ? null : isCorrect(round, answer)
  const score = answers.filter((value, i) => isCorrect(rounds[i], value)).length
  const finished = step === rounds.length
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(motion.matches)
    sync()
    motion.addEventListener('change', sync)
    return () => motion.removeEventListener('change', sync)
  }, [])
  const inlineHint = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    if (hint && inlineHint.current?.offsetHeight) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [hint])

  // After a move, keep as much of the scene as possible above the new controls.
  const playing = useRef(false)
  useLayoutEffect(() => {
    if (!playing.current) return
    const node = panel.current
    if (!node) return
    node.focus({ preventScroll: true })
    const { top, bottom } = node.getBoundingClientRect()
    const margin = window.innerWidth < 768 ? 106 : 32
    const excess = bottom + margin - window.innerHeight
    const available = top - 80
    if (available < 0 || excess > 0) {
      const alignCard = (card.current?.getBoundingClientRect().top ?? 72) - 72
      window.scrollBy(0, Math.min(available, Math.max(alignCard, excess)))
    }
  }, [step, answer])
  function next() {
    setHint(false)
    if (finished) {
      document.getElementById('find-local')?.scrollIntoView()
      setStep(0)
      setReplay(replay + 1)
      setAnswers([])
    } else setStep(step + 1)
  }
  return (
    <div
      ref={card}
      className="grid overflow-hidden rounded-2xl border-2 border-slate-950 bg-card text-card-foreground shadow-[0_5px_0_0_#111827] @4xl/article:grid-cols-[1.12fr_1fr] dark:border-slate-600"
    >
      <div className="relative isolate h-[clamp(9rem,46cqw,21rem)] overflow-hidden border-b-2 border-slate-950 bg-sky-300 @4xl/article:h-auto @4xl/article:border-r-2 @4xl/article:border-b-0">
        <Postcard
          phase={Math.min(step, rounds.length - 1)}
          correct={finished ? score > 0 : correct}
          finalScore={finished ? score : undefined}
          paused={paused || reduced}
        />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between @4xl/article:inset-x-5 @4xl/article:top-5">
          <div className="flex h-10 items-center gap-2 rounded-full border-2 border-white/80 bg-slate-950/90 px-3 text-lg font-bold text-white tabular-nums">
            <Coin />
            <span aria-label={score + ' monede'}>
              {score} <span className="text-sm text-slate-300">/ {rounds.length}</span>
            </span>
          </div>
          {!reduced && (
            <button
              type="button"
              className="grid size-10 place-items-center rounded-full border-2 border-white/80 bg-slate-950/80 text-white hover:bg-slate-950"
              aria-label={paused ? 'Pornește animația' : 'Oprește animația'}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
            </button>
          )}
        </div>
        {round && correct === null && (
          <div className="absolute right-3 bottom-3 flex max-w-[48%] flex-col-reverse items-end gap-2 @4xl/article:right-5 @4xl/article:bottom-5">
            <button
              type="button"
              aria-expanded={hint}
              onClick={() => setHint(!hint)}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-slate-950 bg-amber-300 px-3 text-sm font-bold text-slate-950 shadow-[0_3px_0_0_#111827] hover:bg-amber-200 active:translate-y-0.5 active:shadow-none"
            >
              <Lightbulb size={17} />
              Indiciu
            </button>
            <div aria-live="polite" className="hidden max-w-xs @2xl/article:block">
              {hint && (
                <p className="rounded-xl border-2 border-slate-950 bg-amber-100 px-4 py-3 text-sm leading-5 font-medium text-slate-950 shadow-[0_3px_0_0_#111827]">
                  {round.hint}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
      {/* Reserve room for the slider across rounds. Longer content can still grow. */}
      <div
        className={
          '@container/round flex min-h-[25rem] min-w-0 flex-col px-4 @md/article:min-h-[31rem] @md/article:px-8 @6xl/article:px-11 ' +
          (correct === null ? 'py-4 @md/article:py-8' : 'pt-4 pb-2 @md/article:pt-8 @md/article:pb-3')
        }
      >
        <div
          ref={panel}
          tabIndex={-1}
          className="flex grow scroll-mt-20 scroll-mb-[106px] md:scroll-mb-8 flex-col gap-3 outline-none @xs/round:gap-4 @md/article:gap-5"
          aria-live="polite"
        >
          {finished ? (
            <div className="my-auto space-y-4 @md/article:space-y-6">
              <div>
                <p className="font-semibold text-primary">Rezultat final · {area.name}</p>
                <h2 className="mt-2 text-3xl @sm/round:text-4xl font-bold tracking-tight">
                  {score === rounds.length ? 'Scor perfect!' : score + ' din ' + rounds.length + ' corecte'}
                </h2>
              </div>
              <div>
                {rounds.map((r, i) => (
                  <div key={r.topic} className="flex items-center gap-2 border-b py-2 text-sm">
                    <span className="sr-only">{isCorrect(r, answers[i]) ? 'Corect' : 'Greșit'}</span>
                    {isCorrect(r, answers[i]) ? (
                      <Check size={17} className="shrink-0 text-emerald-600" />
                    ) : (
                      <X size={17} className="shrink-0 text-muted-foreground" />
                    )}
                    <span>{r.topic}</span>
                    <b className="ml-auto text-right text-balance tabular-nums [overflow-wrap:anywhere]">{r.result}</b>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 @md/round:gap-3">
                <Button className={primary + ' max-sm:px-3'} onClick={onRandom}>
                  <Dice5 /> Alt loc
                </Button>
                <Button variant="outline" className={action + ' border-2 border-foreground/80 shadow-foreground/80 max-sm:px-3'} onClick={next}>
                  <RotateCcw /> <span className="@min-[29rem]/round:hidden">Rejoacă</span>
                  <span className="hidden @min-[29rem]/round:inline">Joacă din nou</span>
                </Button>
                <div className="hidden @sm/round:flex">
                  <Share label="Partajează jocul" />
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-sm font-semibold text-muted-foreground [overflow-wrap:anywhere]">
                  {(step > 0 || correct !== null) && <span className="block text-primary @4xl/article:hidden">{area.name}</span>}
                  {correct === null ? 'Întrebarea ' + (step + 1) + ' din ' + rounds.length : round.topic}
                </span>
                <Progress rounds={rounds} answers={answers} step={step} />
              </div>
              {correct === null ? (
                <div className="flex grow flex-col gap-4 @md/article:gap-6 @4xl/article:pt-2">
                  <h2
                    className={'text-[clamp(1.28rem,7.2cqw,2.4rem)] leading-[1.13] font-bold tracking-[-0.025em] text-balance ' + STUDY_DISPLAY}
                  >
                    {round.question}
                  </h2>
                  {hint && (
                    <p
                      ref={inlineHint}
                      className="rounded-xl border-2 border-amber-300 bg-amber-100 px-4 py-3 text-sm leading-5 text-amber-950 @2xl/article:hidden dark:border-amber-400/60 dark:bg-amber-400/10 dark:text-amber-100"
                    >
                      {round.hint}
                    </p>
                  )}
                  <div className="my-auto">
                    <Answers
                      key={step}
                      round={round}
                      submit={(value) => {
                        playing.current = true
                        setAnswers([...answers, value])
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <Reveal round={round} answer={answer} />
                  <div className="mt-auto flex flex-col items-start gap-2 @md/round:gap-3">
                    <Button className={primary + ' w-full'} onClick={next}>
                      {step === rounds.length - 1 ? 'Vezi rezultatul' : 'Întrebarea următoare'} <ArrowRight />
                    </Button>
                    <a
                      className="inline-flex min-h-6 items-center gap-1 text-left text-xs leading-4 text-muted-foreground underline decoration-border underline-offset-4 hover:text-primary"
                      href={source?.original ? source.url : url('metoda', 'sursa-' + round.sourceId)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="text-balance">
                        <span className="max-[380px]:sr-only">Sursa · </span>
                        {round.source}
                      </span>
                      <ArrowUpRight aria-hidden size={14} className="shrink-0" />
                    </a>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
