import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Calendar, ChevronDown, Info, Users } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { Skeleton } from '@/components/ui/skeleton'
import { CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME, CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME } from '@/features/challenges/components/analysis/challenge-entity-analysis-frames'
import { ChallengeEntityReportControls, type ChallengeEntityReportControlsChange } from '@/features/challenges/components/analysis/challenge-entity-report-controls'
import { formatNumber, formatValueWithUnit } from '@/lib/utils'
import { defaultYearRange } from '@/schemas/charts'
import type { ReportPeriodType, TMonth, TQuarter } from '@/schemas/reporting'
import type { ReadState } from './entity-group.data'
import { GROUP_PRESETS, groupPath, type GroupMeasure, type GroupPresetKey, type GroupReportType } from './entity-group.state'

const PILL = 'h-auto rounded-full px-4 py-2 text-sm font-semibold'
const YEARS = Array.from({ length: defaultYearRange.end - defaultYearRange.start + 1 }, (_, index) => defaultYearRange.end - index)

/** „Grup de 7 instituții publice", „Grup de 25 de instituții publice". */
export const automaticTitle = (count: number): string =>
  plural(count, { one: 'Grup de # instituție publică', few: 'Grup de # instituții publice', other: 'Grup de # de instituții publice' })

/** A share in percent with one decimal, through the app's formatter: „43,3%". */
export const formatShare = (part: number, whole: number): string | null =>
  whole > 0 && Number.isFinite(part / whole) ? formatValueWithUnit(Math.round((part / whole) * 1000) / 10, '%', 'standard') : null

// ─────────────────────────────────────────────── the prototype picker ──

/** Prototype only: the preset and the address the real page will have. Kept apart from the page by a dashed rule. */
export function PickerBar({
  current,
  overridden,
  cuis,
  name,
  onPick,
}: {
  readonly current: GroupPresetKey | null
  readonly overridden: boolean
  readonly cuis: readonly string[]
  readonly name: string | null
  readonly onPick: (key: GroupPresetKey) => void
}) {
  const chip = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${active ? 'border-foreground font-semibold text-foreground' : 'border-border/60 text-muted-foreground hover:text-foreground'}`
  const address = cuis.length > 0 ? `${groupPath(cuis)}${name ? `?name=${encodeURIComponent(name)}` : ''}` : '—'
  return (
    <div className="mx-auto w-full max-w-3xl space-y-2 border-b border-dashed px-4 pb-3 pt-4 sm:px-6 lg:px-10">
      <nav aria-label={t`Alege grupul (prototip)`} className="flex flex-wrap gap-1.5">
        {GROUP_PRESETS.map((preset) => (
          <button key={preset.key} type="button" aria-pressed={!overridden && preset.key === current} onClick={() => onPick(preset.key)} className={chip(!overridden && preset.key === current)}>
            {preset.label()}
          </button>
        ))}
      </nav>
      <p className="break-all text-xs text-muted-foreground">
        {overridden ? t`Din ?cuis= · ` : null}
        {t`Adresa paginii reale:`} <code className="font-mono text-foreground">{address}</code>
      </p>
    </div>
  )
}

// ──────────────────────────────────────────────────────── the header ──

export function GroupHeader({
  title,
  automaticLine,
  population,
  periodLabel,
  year,
  periodType,
  quarter,
  month,
  reportType,
  measure,
  onControlsChange,
  onToggleMeasure,
}: {
  readonly title: string
  /** The automatic title, shown as metadata when a name is given. */
  readonly automaticLine: string | null
  readonly population: ReadState<number | null>
  readonly periodLabel: string
  readonly year: number
  readonly periodType: ReportPeriodType
  readonly quarter: TQuarter
  readonly month: TMonth
  readonly reportType: GroupReportType
  readonly measure: GroupMeasure
  readonly onControlsChange: (patch: ChallengeEntityReportControlsChange) => void
  readonly onToggleMeasure: () => void
}) {
  const [isYearMenuOpen, setIsYearMenuOpen] = useState(false)
  return (
    <section className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
      <div className={CHALLENGE_ENTITY_HERO_CONTENT_CLASS_NAME}>
        <div className="space-y-2">
          {/* The whole title, never clamped (owner's entity-header decision, 29 Nov). */}
          <h1 className="scroll-mt-24 text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl">{title}</h1>
          <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums">
            {automaticLine ? (
              <>
                <span>{automaticLine}</span>
                <span aria-hidden="true">·</span>
              </>
            ) : null}
            <PopulationText population={population} />
            <span aria-hidden="true">·</span>
            <span>{periodLabel}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ResponsivePopover
            open={isYearMenuOpen}
            onOpenChange={setIsYearMenuOpen}
            align="start"
            mobileSide="bottom"
            title={t`Perioadă și tip de raport`}
            className="min-h-0 max-h-[70vh] sm:w-auto sm:p-0"
            trigger={
              <button
                type="button"
                aria-label={`${periodLabel} — ${t`Deschide filtrele de raportare`}`}
                className="inline-flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border/60 bg-muted/40 px-4 py-2 text-sm font-semibold text-foreground tabular-nums transition-colors hover:bg-muted/70 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:justify-start"
              >
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{periodLabel}</span>
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            }
            content={
              isYearMenuOpen ? (
                <ChallengeEntityReportControls
                  locale="ro"
                  periodType={periodType}
                  selectedYear={year}
                  quarter={quarter}
                  month={month}
                  availableYears={YEARS}
                  reportType={reportType}
                  reportTypeOptions={['PRINCIPAL_AGGREGATED', 'DETAILED']}
                  reportCopyVariant="entity"
                  onChange={onControlsChange}
                />
              ) : null
            }
          />
          <Button type="button" variant="outline" size="sm" className={PILL} aria-pressed={measure === 'per_capita'} onClick={onToggleMeasure}>
            <Users className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {measure === 'total' ? t`Arată per capita` : t`Arată total`}
          </Button>
        </div>
      </div>
    </section>
  )
}

function PopulationText({ population }: { readonly population: ReadState<number | null> }) {
  if (population.kind === 'loading') return <Skeleton className="inline-block h-4 w-28 align-middle" />
  if (population.kind === 'error') {
    return (
      <span>
        {t`Populația nu s-a putut citi.`}{' '}
        <button type="button" onClick={population.retry} className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
          {t`Încearcă din nou`}
        </button>
      </span>
    )
  }
  if (population.data === null) return <span>{t`fără populație`}</span>
  const value = formatNumber(population.data, 'standard')
  return <span>{t`${value} locuitori`}</span>
}

// ──────────────────────────────────────────── notices and messages ──

/** What the page left out of the sum, in plain text-sm (no badge). */
export function LeftOutNotice({ lines }: { readonly lines: readonly string[] }) {
  if (lines.length === 0) return null
  return (
    <div role="status" className="space-y-1 rounded-[20px] border border-border/60 px-4 py-3 text-sm text-muted-foreground">
      <p className="font-semibold text-foreground">{t`Am lăsat în afara sumei:`}</p>
      <ul className="list-disc space-y-0.5 pl-5">
        {lines.map((line) => (
          <li key={line} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A page that sums nothing: too many codes, or fewer than two institutions. */
export function GroupMessagePage({ title, body, action }: { readonly title: string; readonly body: ReactNode; readonly action?: ReactNode }) {
  return (
    <section className={CHALLENGE_ENTITY_HERO_FRAME_CLASS_NAME}>
      <div className="space-y-3">
        <h1 className="text-balance break-words text-[2.25rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground lg:text-5xl">{title}</h1>
        <div className="space-y-2 text-sm leading-6 text-muted-foreground">{body}</div>
        {action}
      </div>
    </section>
  )
}

export function PublicInstitutionsLink() {
  return (
    <Button asChild variant="outline" className="rounded-full">
      <Link to="/public-institutions">{t`Caută instituții publice`}</Link>
    </Button>
  )
}

/** A section that did not read: said in words, with a retry; the other sections stay. */
export function SectionError({ text, onRetry, className }: { readonly text: string; readonly onRetry: () => void; readonly className?: string }) {
  return (
    <div role="status" className={`rounded-[24px] border border-dashed border-border/60 bg-muted/20 px-5 py-6 ${className ?? ''}`}>
      <p className="text-sm text-muted-foreground">{text}</p>
      <Button type="button" variant="outline" size="sm" className="mt-4 rounded-full" onClick={onRetry}>
        {t`Încearcă din nou`}
      </Button>
    </div>
  )
}

// ───────────────────────────────────────────── the note and the strip ──

export type TransfersFigures = { readonly amount: string; readonly share: string | null; readonly count: number }

/** Variant `nota`: one small marker that opens the note on what the sum means. */
export function TransfersNoteMarker({ figures }: { readonly figures: ReadState<TransfersFigures> }) {
  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <span>{t`Ce înseamnă suma`}</span>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t`Despre suma grupului și transferuri`}
            data-testid="entity-group-note-marker"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] text-sm leading-6" data-testid="entity-group-note">
          <NoteText figures={figures} />
        </PopoverContent>
      </Popover>
    </div>
  )
}

function NoteText({ figures }: { readonly figures: ReadState<TransfersFigures> }) {
  if (figures.kind === 'loading') return <Skeleton className="h-24 w-full" />
  if (figures.kind === 'error') {
    return <p>{t`Sumele adună rapoartele instituțiilor, așa cum apar pe paginile lor. Suma pe codurile de transfer nu s-a putut citi acum.`}</p>
  }
  const { count, amount } = figures.data
  return (
    <p>
      {t`Sumele adună rapoartele celor ${count} instituții, așa cum apar pe paginile lor. Transferurile către instituții publice sunt incluse: ${amount} din cheltuieli (codurile 51.01 și 51.02). Datele nu arată cine a primit un transfer, așa că banii trecuți de la un membru la altul nu pot fi separați.`}
    </p>
  )
}

/**
 * Variant `banda`: THROWAWAY copy for the comparison only. The real transfers strip is built for `/entities/$cui` by
 * another session (client-dev-polish); the group page reuses that one when it exists. Do not promote this component.
 */
export function TransfersStripDraft({ figures, excluded, onToggle }: { readonly figures: ReadState<TransfersFigures>; readonly excluded: boolean; readonly onToggle: () => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-[20px] border border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between" data-testid="entity-group-strip">
      <div className="min-w-0 space-y-0.5 text-sm">
        {figures.kind === 'loading' ? (
          <Skeleton className="h-5 w-64 max-w-full" />
        ) : figures.kind === 'error' ? (
          <p className="text-muted-foreground">{t`Suma transferurilor nu s-a putut citi acum.`}</p>
        ) : (
          <p className="font-semibold tabular-nums text-foreground">
            {figures.data.share
              ? t`Transferuri către instituții publice: ${figures.data.amount} (${figures.data.share} din cheltuieli)`
              : t`Transferuri către instituții publice: ${figures.data.amount}`}
          </p>
        )}
        <p className="text-xs text-muted-foreground">{t`Cifrele de sus rămân suma întreagă; butonul schimbă doar distribuția de mai jos.`}</p>
      </div>
      <Button type="button" variant="outline" size="sm" className={`${PILL} shrink-0 self-start sm:self-auto`} aria-pressed={excluded} onClick={onToggle} disabled={figures.kind !== 'ready'}>
        {excluded ? t`Include transferurile` : t`Exclude transferurile`}
      </Button>
    </div>
  )
}
