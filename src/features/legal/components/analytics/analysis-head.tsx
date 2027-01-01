import { useId, type Ref } from 'react'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, X } from 'lucide-react'
import { DataStatusBadge } from '@/components/data-trust'
import { HeadlinePhrase } from '@/components/filters/filter-sheet/headline-phrase'
import { HEADLINE_ROOM, headlineSize } from '@/components/filters/filter-sheet/headline-room'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { cn } from '@/lib/utils'
import type { LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { isLegalAnalyticsMock } from '../../api/legal-analytics-api'
import type { Question } from '../../lib/analytics-question'
import { axisWords, phrasesOf, sentenceOf, subjectOf, withoutPhrase } from '../../lib/analytics-sentence'
import type { Move } from '../../lib/analytics-view'
import { formatLegalDate } from '../../lib/legal-format'
import { AddFilter, CopyLink, FiltersButton, NotesMarker, PeriodMenu, QuestionsMenu } from './analysis-controls'
import { AnalyticsProblem } from './analytics-notes'
import { keepLanguage } from '@/lib/keep-language'

/** The figures' date, at the head's right: the day the analysis layer was computed (nothing until the head loads). */
function Freshness({ head, locale }: { readonly head: LegalAnalyticsHead | undefined; readonly locale: string }) {
  if (!head) return null
  const computed = formatLegalDate(head.layer.builtAt, locale)
  return (
    <span className="text-right text-xs tabular-nums text-muted-foreground">
      <span className="whitespace-nowrap">{t`Strat calculat pe ${computed}`}</span>
      <span className="hidden sm:inline"> · </span>
      <span className="block whitespace-nowrap sm:inline">{t`Portal Legislativ`}</span>
    </span>
  )
}

/**
 * A headline phrase before the head is read: its words, and the ✕ that removes its filter (which needs no head). The
 * caller names the ✕ as `HeadlinePhrase`'s, so both are one message in the catalogue.
 */
export function PhraseBeforeHead({ text, removeLabel, onRemove }: { readonly text: string; readonly removeLabel: string; readonly onRemove: () => void }) {
  return (
    <span>
      {text}
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="ml-[0.15em] inline-flex size-[0.7em] items-center justify-center rounded-full align-middle text-muted-foreground/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-full" aria-hidden="true" />
      </button>
    </span>
  )
}

/**
 * The page's head: the way back to „Legislație", the layer's date, the selection as the headline (each filter a
 * phrase whose ✕ drops it), and one row of controls. A head that did not load is said under the controls that
 * need it; the bands that answered stay.
 */
export function AnalysisHead({
  q,
  move,
  head,
  headError,
  locale,
  warnings,
  notes,
  onFilters,
  filtersRef,
}: {
  readonly q: Question
  readonly move: Move
  readonly head: LegalAnalyticsHead | undefined
  readonly headError: unknown
  readonly locale: string
  readonly warnings: readonly string[]
  readonly notes: readonly string[]
  readonly onFilters: () => void
  /** The „Filtre" button: where the focus returns when the control that opened the filters is gone. */
  readonly filtersRef: Ref<HTMLButtonElement>
}) {
  const plain = sentenceOf(q)
  // why the filters wait, for assistive technology: the head's failure, or a note while it is read
  const reasonId = useId()
  const reason = head ? undefined : reasonId
  return (
    <section className="relative border-b" aria-labelledby="legal-analytics-title">
      <TwoLayerLattice idPrefix="legal-analytics" />
      <RuledFrame className="py-10 sm:py-12 lg:py-14">
        <CornerTicks />
        <div className="flex items-center justify-between gap-4">
          <MonoLabel className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <Link to="/legislation" search={keepLanguage as never} className="group inline-flex min-h-11 items-center gap-1.5 hover:text-foreground sm:min-h-0">
              <ArrowLeft className="size-3 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              <span>{t`Legislație`}</span>
            </Link>
            <span className="hidden items-center gap-2 sm:flex">
              <span aria-hidden="true">/</span>
              <span>{t`Analize`}</span>
            </span>
          </MonoLabel>
          <span className="flex items-center gap-3">
            {/* Under mock mode every figure on the page is a fixture: said at the top (data-trust contract). */}
            {isLegalAnalyticsMock() ? <DataStatusBadge status="mock" /> : null}
            <Freshness head={head} locale={locale} />
          </span>
        </div>
        <div className="mt-4 @container sm:mt-6">
          <div className={HEADLINE_ROOM}>
            <h1 id="legal-analytics-title" aria-label={plain} className={cn(headlineSize(plain.length), 'text-balance break-words font-extrabold leading-[1.02] tracking-tighter text-foreground')}>
              {subjectOf(q)}
              {phrasesOf(q).map((phrase) => (
                <span key={phrase.field}>
                  {phrase.before}
                  {/* before the head, what the phrase would open is not there; its ✕ is */}
                  {head ? (
                    <HeadlinePhrase text={phrase.text} removeLabel={t`Scoate „${phrase.text}”`} onOpen={onFilters} onRemove={() => move(withoutPhrase(q, phrase.field))} />
                  ) : (
                    <PhraseBeforeHead text={phrase.text} removeLabel={t`Scoate „${phrase.text}”`} onRemove={() => move(withoutPhrase(q, phrase.field))} />
                  )}
                </span>
              ))}
              {axisWords(q)}
            </h1>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
          <PeriodMenu q={q} move={move} head={head} />
          <span className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <AddFilter q={q} move={move} head={head} describedBy={reason} />
            <FiltersButton ref={filtersRef} q={q} onClick={onFilters} disabled={!head} describedBy={reason} />
            <QuestionsMenu move={move} />
            <CopyLink />
            <NotesMarker warnings={warnings} notes={notes} />
          </span>
        </div>
        {headError ? (
          <div id={reasonId} className="mt-3">
            <AnalyticsProblem error={headError} />
          </div>
        ) : !head ? (
          <span id={reasonId} className="sr-only">
            {t`Filtrele sunt disponibile după ce se citesc datele analizei.`}
          </span>
        ) : null}
        {/* The crux on the head's bottom rule, where the bar begins. */}
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}
