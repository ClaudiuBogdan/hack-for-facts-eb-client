import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { SheetTrigger } from '@/components/ui/sheet'
import { FIELD, TALL } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { cn } from '@/lib/utils'
import { useParliamentMember } from '../hooks/use-parliament-data'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import type { StenogrameModel, StenogramePatch } from '../hooks/use-stenograme-model'
import { formatMemberName } from '../lib/formatting'
import { shortDay } from '../lib/stenograme-dates'
import { STENOGRAME_CAMERAS, STENOGRAME_CAMERA_LABEL } from '../lib/stenograme-labels'
import { stenogramAvailabilityLabel } from '../lib/stenogram-presentation'
import { mergeListSearch } from './parliament-list-kit'

/**
 * The Stenograme list's controls (design B, 9 Dec 2026): one bar (search, the two views, the year, the chamber from
 * `lg`, „Filtre"), and a chip for each filter the bar itself does not show. The full set is in the sheet
 * (`stenograme-filter-sheet.tsx`).
 */

const ALL = 'toate'
const SELECT_CLASS = 'h-11 rounded-none px-2.5 text-sm shadow-none sm:h-10'
export const STENOGRAME_SET_CLASS = 'border-primary/50 bg-primary/5 font-medium'

/**
 * Pinned under the section bar from `sm` (`PARLIAMENT_UNDER_BAR_TOP_CLASS`, here behind `sm:`; Tailwind reads the
 * class from this literal, and a test holds it to the constant). Not pinned on a phone, where two pinned rows would
 * take a fifth of the screen. Under the bar's `z-20`.
 */
export const STENOGRAME_TOOLBAR_PIN_CLASS = 'sm:sticky sm:top-[49px] sm:z-10'

/** A link that changes this list's address in place: every other key kept (the language included), no Back step. */
export function StenogrameFilterLink({
  patch,
  className,
  current,
  children,
}: {
  readonly patch: StenogramePatch
  readonly className?: string
  readonly current?: boolean
  readonly children: ReactNode
}) {
  return (
    <Link
      to="."
      activeOptions={{ exact: true }}
      search={((previous: Record<string, unknown>) => mergeListSearch(previous, patch)) as never}
      replace
      resetScroll={false}
      aria-current={current ? 'page' : undefined}
      className={className}
    >
      {children}
    </Link>
  )
}

// ──────────────────────────────────────────────────────────── search ──

/**
 * The search words: typed, then sent once the typing pauses; the ✕ clears them at once. The sittings wait longer: that
 * search groups every speech by sitting, and the API runs one at a time.
 */
function SearchField({ model, className }: { readonly model: StenogrameModel; readonly className?: string }) {
  const committed = model.search.q ?? ''
  const [draft, setDraft] = useState(committed)
  const last = useRef(committed)
  const sittings = model.view === 'sedinte'
  const pause = sittings ? 600 : 300
  const commit = useRef(model.commit)
  commit.current = model.commit

  // A change from outside (a link, „Șterge filtrele") replaces what is typed; the reader's own typing is kept.
  useEffect(() => {
    if (committed !== last.current) {
      last.current = committed
      setDraft(committed)
    }
  }, [committed])

  useEffect(() => {
    const next = draft.trim()
    if (next === committed) return
    const handle = window.setTimeout(() => {
      last.current = next
      commit.current({ q: next.length > 0 ? next : undefined })
    }, pause)
    return () => window.clearTimeout(handle)
  }, [draft, committed, pause])

  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        maxLength={200}
        aria-label={sittings ? t`Caută în textul ședințelor` : t`Caută în intervenții`}
        placeholder={sittings ? t`Caută în textul ședințelor…` : t`Caută un subiect: buget, educație…`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className={cn(FIELD, 'pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden')}
        data-steno-search
      />
      {draft ? (
        <button
          type="button"
          aria-label={t`Șterge căutarea`}
          onClick={() => {
            last.current = ''
            setDraft('')
            commit.current({ q: undefined })
          }}
          className="absolute right-0 top-0 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground sm:size-10"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

// ───────────────────────────────────────────────────────── the views ──

/** The two views as links (the view is the address): a change keeps the filters both views share. */
function ViewSwitch({ model, className }: { readonly model: StenogrameModel; readonly className?: string }) {
  const item = (current: boolean) =>
    cn(
      'inline-flex items-center justify-center bg-background px-3 text-sm transition-colors',
      TALL,
      current ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
    )
  return (
    <nav aria-label={t`Mod de citire a stenogramelor`} className={cn('grid shrink-0 grid-cols-2 gap-px border bg-border/70', className)}>
      <StenogrameFilterLink patch={{ view: undefined }} className={item(model.view === 'sedinte')} current={model.view === 'sedinte'}>
        <Trans>Ședințe</Trans>
      </StenogrameFilterLink>
      {/* The availability describes a sitting's capture: it does not travel to the interventions. */}
      <StenogrameFilterLink patch={{ view: 'interventii', disponibilitate: undefined }} className={item(model.view === 'interventii')} current={model.view === 'interventii'}>
        <Trans>Intervenții</Trans>
      </StenogrameFilterLink>
    </nav>
  )
}

// ───────────────────────────────────────────────────── year, chamber ──

/**
 * The year: optional on sittings („Toți anii"), the list's bound on interventions (no „all years" there). Not shown on
 * interventions when a speaker or explicit dates already bound the list.
 */
export function StenogrameYearSelect({ model, className }: { readonly model: StenogrameModel; readonly className?: string }) {
  if (!model.yearApplies) return null
  const sittings = model.view === 'sedinte'
  // The list by year is always bound to one; the sittings and the ranked search read them all until one is chosen.
  const optional = sittings || model.ranked
  const value = optional ? (model.search.an === undefined ? ALL : String(model.search.an)) : String(model.year)
  const years = [...new Set([...model.years, ...(value === ALL ? [] : [Number(value)])])].sort((left, right) => right - left)
  return (
    <ChoiceSelect
      label={sittings ? t`Anul ședințelor` : t`Anul intervențiilor`}
      value={value}
      // Dates win over the year, so a year chosen over them would change nothing: it takes their place.
      onChange={(next) => model.commit({ an: next === ALL ? undefined : Number(next), from: undefined, to: undefined })}
      groups={[{ options: [...(optional ? [{ value: ALL, label: t`Toți anii` }] : []), ...years.map((year) => ({ value: String(year), label: String(year) }))] }]}
      triggerClassName={cn(SELECT_CLASS, 'tabular-nums', optional && model.search.an !== undefined && STENOGRAME_SET_CLASS, className)}
    />
  )
}

function ChamberSelect({ model, className }: { readonly model: StenogrameModel; readonly className?: string }) {
  const { i18n } = useLingui()
  return (
    <ChoiceSelect
      label={t`Camera`}
      value={model.search.camera ?? ALL}
      onChange={(next) => model.commit({ camera: STENOGRAME_CAMERAS.find((camera) => camera === next) })}
      groups={[{ options: [{ value: ALL, label: t`Toate camerele` }, ...STENOGRAME_CAMERAS.map((camera) => ({ value: camera, label: i18n._(STENOGRAME_CAMERA_LABEL[camera]) }))] }]}
      triggerClassName={cn(SELECT_CLASS, model.search.camera && STENOGRAME_SET_CLASS, className)}
    />
  )
}

// ────────────────────────────────────────────────────────── the bar ──

/**
 * One line from `sm` (search, the views, the year, the chamber from `lg`, „Filtre"); on a phone two: the search with
 * „Filtre", then the views and the year.
 */
export function StenogrameToolbar({ model }: { readonly model: StenogrameModel }) {
  return (
    <div
      className={cn('grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b bg-background py-2 sm:flex sm:items-center print:hidden', STENOGRAME_TOOLBAR_PIN_CLASS)}
      data-steno-toolbar
    >
      <SearchField model={model} className="sm:flex-1" />
      <SheetTrigger
        className={cn(
          TALL,
          'inline-flex shrink-0 items-center justify-center gap-2 border bg-background px-3 text-sm hover:bg-muted sm:order-last',
          model.activeCount > 0 && STENOGRAME_SET_CLASS,
        )}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        <Trans>Filtre</Trans>
        {model.activeCount > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{model.activeCount}</span> : null}
      </SheetTrigger>
      <div className="col-span-2 flex min-w-0 items-center gap-2">
        <ViewSwitch model={model} className="flex-1 sm:flex-none" />
        <StenogrameYearSelect model={model} className="w-28 shrink-0" />
        <ChamberSelect model={model} className="hidden w-48 shrink-0 lg:flex" />
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────────────────── chips ──

/** The chosen speaker's name: a mandate's member (today's key) or a person across legislatures, as published. */
export function StenogrameSpeakerName({ model }: { readonly model: StenogrameModel }) {
  const { speaker } = model
  const member = useParliamentMember(speaker.kind === 'mandate' ? speaker.mandateKey : '')
  if (speaker.kind === 'mandate') return <>{member.data ? formatMemberName(member.data.firstName, member.data.lastName) : speaker.mandateKey}</>
  if (speaker.kind === 'person' && speaker.state === 'ready') return <>{speaker.person.name}</>
  if (speaker.kind === 'person' && speaker.state === 'loading') return <Trans>se încarcă…</Trans>
  // A read that failed is not an unknown person: the list under the chip says so and offers the retry.
  if (speaker.kind === 'person' && speaker.state === 'failed') return <Trans>nu s-a încărcat</Trans>
  return <Trans>necunoscut</Trans>
}

function FilterChip({
  children,
  clearLabel,
  onClear,
  className,
}: {
  readonly children: ReactNode
  readonly clearLabel: string
  readonly onClear: () => void
  readonly className?: string
}) {
  return (
    <span className={cn('inline-flex max-w-full items-center border border-primary/50 bg-primary/5 pl-2.5 text-sm', className)}>
      <span className="min-w-0 truncate">{children}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={clearLabel}
        className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:size-9"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  )
}

/**
 * A chip for each filter the bar does not show by itself: the speaker, the day or the period, the availability, and
 * the chamber where its select is not on the bar (below `lg`). The year and the search words are read in their own
 * fields. The row is drawn only for a chip; „Șterge tot" is always in the sheet, and the empty state has its own.
 */
export function StenogrameActiveChips({ model }: { readonly model: StenogrameModel }) {
  const { i18n } = useLingui()
  const locale = useParliamentLocale()
  const { search, view, commit } = model
  const speaker = model.speaker.kind !== 'none'
  const availability = view === 'sedinte' ? search.disponibilitate : undefined
  const period = Boolean(search.from || search.to)
  if (!speaker && !availability && !period && !search.camera) return null
  const day = model.selectedDay ? shortDay(model.selectedDay, locale) : undefined
  const periodText = day ? t`Ziua: ${day}` : `${search.from ? shortDay(search.from, locale) : '…'} – ${search.to ? shortDay(search.to, locale) : '…'}`
  return (
    // The chamber's chip stands in for its select, which the bar has from `lg`: alone, the row is not drawn there.
    <div className={cn('mt-2 flex flex-wrap items-center gap-2', !speaker && !availability && !period && 'lg:hidden')} data-steno-chips>
      {speaker ? (
        <FilterChip clearLabel={t`Elimină filtrul de vorbitor`} onClear={() => commit({ vorbitor: undefined, persoana: undefined })}>
          <Trans>
            Vorbitor: <StenogrameSpeakerName model={model} />
          </Trans>
        </FilterChip>
      ) : null}
      {search.camera ? (
        <FilterChip clearLabel={t`Elimină filtrul de cameră`} onClear={() => commit({ camera: undefined })} className="lg:hidden">
          {i18n._(STENOGRAME_CAMERA_LABEL[search.camera])}
        </FilterChip>
      ) : null}
      {availability ? (
        <FilterChip clearLabel={t`Elimină filtrul de disponibilitate`} onClear={() => commit({ disponibilitate: undefined })}>
          {stenogramAvailabilityLabel(availability)}
        </FilterChip>
      ) : null}
      {period ? (
        <FilterChip clearLabel={model.selectedDay ? t`Elimină filtrul de zi` : t`Elimină filtrul de perioadă`} onClear={() => commit({ from: undefined, to: undefined })}>
          {periodText}
        </FilterChip>
      ) : null}
      <button type="button" onClick={model.clearAll} className={cn(TALL, 'px-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline')}>
        <Trans>Șterge filtrele</Trans>
      </button>
    </div>
  )
}
