import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { CELL, Chip, FIELD, Group, Notice, OPTION, Options, Row, SHEET_CLOSE, TALL } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useParliamentMember, useParliamentMembers } from '@/features/parliament/hooks/use-parliament-data'
import { formatMemberName, getChamberLabel } from '@/features/parliament/lib/formatting'
import { stenogramAvailabilityLabel, stenogramChamberLabel } from '@/features/parliament/lib/stenogram-presentation'
import { useIsMobile } from '@/hooks/use-mobile'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { cn } from '@/lib/utils'
import type { ParliamentSpeechesSearch } from '@/schemas/parliament'
import { TabLink } from './tabs.shared'
import { shortDay, type StenoModel } from './tab-stenograme.model'

/**
 * The tab's controls in the front-door language: one bar (search, the two views, the year, the chamber, „Filtre"),
 * the full set in a sheet built from the analysis pages' filter kit, and a chip for each filter the bar itself
 * does not show.
 */

const ALL = 'toate'
const SELECT_CLASS = 'h-11 rounded-none px-2.5 text-sm shadow-none sm:h-10'
const SET_CLASS = 'border-primary/50 bg-primary/5 font-medium'

type Camera = NonNullable<ParliamentSpeechesSearch['camera']>
const CAMERAS: readonly Camera[] = ['camera', 'senat', 'comun']
const cameraLabel = (camera: Camera) => stenogramChamberLabel(camera === 'camera' ? 'camera_deputatilor' : camera)

type Availability = NonNullable<ParliamentSpeechesSearch['disponibilitate']>
const AVAILABILITIES: readonly Availability[] = ['COMPLETE', 'PARTIAL', 'SOURCE_ONLY']

// ──────────────────────────────────────────────────────────── search ──

/** The search words: typed, then sent 300 ms after the last key (as today); the ✕ clears them at once. */
export function SearchField({ model, className }: { readonly model: StenoModel; readonly className?: string }) {
  const committed = model.search.q ?? ''
  const [draft, setDraft] = useState(committed)
  const last = useRef(committed)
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
    }, 300)
    return () => window.clearTimeout(handle)
  }, [draft, committed])

  const label = model.view === 'sedinte' ? 'Caută în textul ședințelor' : 'Caută în intervenții'
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        maxLength={200}
        aria-label={label}
        placeholder={model.view === 'sedinte' ? 'Caută în textul ședințelor…' : 'Caută un subiect: buget, educație…'}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className={cn(FIELD, 'pl-9 pr-11 [&::-webkit-search-cancel-button]:hidden')}
      />
      {draft ? (
        <button
          type="button"
          aria-label="Șterge căutarea"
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

/** The two views as links (the view is the address): changing it keeps the filters both views share. */
export function ViewSwitch({ model, className }: { readonly model: StenoModel; readonly className?: string }) {
  const item = (current: boolean) =>
    cn('inline-flex items-center justify-center bg-background px-3 text-sm transition-colors', TALL, current ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')
  return (
    <nav aria-label="Mod de citire a stenogramelor" className={cn('grid shrink-0 grid-cols-2 gap-px border bg-border/70', className)}>
      <TabLink patch={{ view: undefined }} className={item(model.view === 'sedinte')} ariaCurrent={model.view === 'sedinte' ? 'page' : undefined}>
        Ședințe
      </TabLink>
      {/* The availability filter describes a sitting's capture: it does not travel to the interventions. */}
      <TabLink patch={{ view: 'interventii', disponibilitate: undefined }} className={item(model.view === 'interventii')} ariaCurrent={model.view === 'interventii' ? 'page' : undefined}>
        Intervenții
      </TabLink>
    </nav>
  )
}

// ───────────────────────────────────────────────────── year, chamber ──

/** The year: optional on sittings („Toți anii"), the list's bound on interventions (no „all years" there). */
export function YearSelect({ model, className }: { readonly model: StenoModel; readonly className?: string }) {
  const sittings = model.view === 'sedinte'
  const value = sittings ? (model.search.an === undefined ? ALL : String(model.search.an)) : String(model.year)
  const years = [...new Set([...model.years, ...(value === ALL ? [] : [Number(value)])])].sort((left, right) => right - left)
  return (
    <ChoiceSelect
      label={sittings ? 'Anul ședințelor' : 'Anul intervențiilor'}
      value={value}
      onChange={(next) => model.commit({ an: next === ALL ? undefined : Number(next) })}
      groups={[{ options: [...(sittings ? [{ value: ALL, label: 'Toți anii' }] : []), ...years.map((year) => ({ value: String(year), label: String(year) }))] }]}
      triggerClassName={cn(SELECT_CLASS, 'tabular-nums', sittings && model.search.an !== undefined && SET_CLASS, className)}
    />
  )
}

export function ChamberSelect({ model, className }: { readonly model: StenoModel; readonly className?: string }) {
  return (
    <ChoiceSelect
      label="Camera"
      value={model.search.camera ?? ALL}
      onChange={(next) => model.commit({ camera: CAMERAS.find((camera) => camera === next) })}
      groups={[{ options: [{ value: ALL, label: 'Toate camerele' }, ...CAMERAS.map((camera) => ({ value: camera, label: cameraLabel(camera) }))] }]}
      triggerClassName={cn(SELECT_CLASS, model.search.camera && SET_CLASS, className)}
    />
  )
}

// ────────────────────────────────────────────────────────── the bar ──

/**
 * One line from `sm` (search, the views, the year, the chamber, „Filtre"); on a phone two: the search with
 * „Filtre", then the views and the year. Pinned under the section bar from `sm` only: on a phone two pinned rows
 * would take a fifth of the screen.
 */
export function Toolbar({ model, withYear = true, onOpenFilters }: { readonly model: StenoModel; readonly withYear?: boolean; readonly onOpenFilters: () => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b bg-background py-2 sm:sticky sm:top-12 sm:z-10 sm:flex sm:items-center" data-steno-toolbar>
      <SearchField model={model} className="sm:flex-1" />
      <button type="button" onClick={onOpenFilters} className={cn(TALL, 'inline-flex shrink-0 items-center justify-center gap-2 border bg-background px-3 text-sm hover:bg-muted sm:order-last', model.activeCount > 0 && SET_CLASS)}>
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        Filtre
        {model.activeCount > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{model.activeCount}</span> : null}
      </button>
      <div className="col-span-2 flex min-w-0 items-center gap-2">
        <ViewSwitch model={model} className="flex-1 sm:flex-none" />
        {withYear ? <YearSelect model={model} className="w-28 shrink-0" /> : null}
        <ChamberSelect model={model} className="hidden w-48 shrink-0 lg:flex" />
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────────────────── chips ──

function SpeakerName({ mandateKey }: { readonly mandateKey: string }) {
  const { data: member } = useParliamentMember(mandateKey)
  return <>{member ? formatMemberName(member.firstName, member.lastName) : mandateKey}</>
}

function FilterChip({ children, clearLabel, onClear, className }: { readonly children: ReactNode; readonly clearLabel: string; readonly onClear: () => void; readonly className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center border border-primary/50 bg-primary/5 pl-2.5 text-sm', className)}>
      <span className="min-w-0 truncate">{children}</span>
      <button type="button" onClick={onClear} aria-label={clearLabel} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:size-9">
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </span>
  )
}

/**
 * A chip for each filter the bar does not show by itself: the speaker, the day or the period, the availability,
 * and the chamber where its select is not on the bar. The year and the search words are read in their own fields.
 */
export function ActiveChips({ model, periodOnBar = false }: { readonly model: StenoModel; readonly periodOnBar?: boolean }) {
  const { search, view, commit } = model
  const speaker = Boolean(search.vorbitor)
  const availability = view === 'sedinte' && Boolean(search.disponibilitate)
  const period = Boolean(search.from || search.to) && !periodOnBar
  // The row is drawn only for a chip: with none, the bar already shows every filter, and „Șterge tot" is in the sheet.
  if (!speaker && !availability && !period && !search.camera) return null
  return (
    // The chamber's chip stands in for its select, which the bar has from `lg`: alone, the row is not drawn there.
    <div className={cn('mt-2 flex flex-wrap items-center gap-2', !speaker && !availability && !period && 'lg:hidden')} data-steno-chips>
      {search.vorbitor ? (
        <FilterChip clearLabel="Elimină filtrul de vorbitor" onClear={() => commit({ vorbitor: undefined })}>
          Vorbitor: <SpeakerName mandateKey={search.vorbitor} />
        </FilterChip>
      ) : null}
      {search.camera ? (
        <FilterChip clearLabel="Elimină filtrul de cameră" onClear={() => commit({ camera: undefined })} className="lg:hidden">
          {cameraLabel(search.camera)}
        </FilterChip>
      ) : null}
      {availability && search.disponibilitate ? (
        <FilterChip clearLabel="Elimină filtrul de disponibilitate" onClear={() => commit({ disponibilitate: undefined })}>
          {stenogramAvailabilityLabel(search.disponibilitate)}
        </FilterChip>
      ) : null}
      {period ? (
        <FilterChip clearLabel={model.selectedDay ? 'Elimină filtrul de zi' : 'Elimină filtrul de perioadă'} onClear={() => commit({ from: undefined, to: undefined })}>
          {model.selectedDay ? `Ziua: ${shortDay(model.selectedDay)}` : `${search.from ? shortDay(search.from) : '…'} – ${search.to ? shortDay(search.to) : '…'}`}
        </FilterChip>
      ) : null}
      <button type="button" onClick={model.clearAll} className={cn(TALL, 'px-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline')}>
        Șterge filtrele
      </button>
    </div>
  )
}

// ──────────────────────────────────────────────────────── the sheet ──

/** The speaker, searched in the members' directory (eight matches, as today; the latest legislature only). */
function SpeakerMatches({ term, onPick }: { readonly term: string; readonly onPick: (mandateKey: string) => void }) {
  const { data, isLoading, isError, refetch } = useParliamentMembers({ q: term, pageSize: 8 })
  const members = (data?.members ?? []).slice(0, 8)
  return (
    <Options
      id="proto-steno-speakers"
      label="Parlamentari"
      notices={
        isLoading ? (
          <Notice kind="loading">Se caută…</Notice>
        ) : isError ? (
          <Notice kind="failed" onRetry={() => void refetch()}>
            Căutarea nu a mers.
          </Notice>
        ) : members.length === 0 ? (
          <Notice kind="empty">{`Niciun parlamentar pentru „${term}".`}</Notice>
        ) : null
      }
    >
      {members.map((member) => (
        <button key={member.memberId} type="button" role="option" aria-selected={false} onClick={() => onPick(member.memberId)} className={OPTION}>
          <span className="min-w-0 truncate">{formatMemberName(member.firstName, member.lastName)}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {getChamberLabel(member.chamber)} · {member.groupName}
          </span>
        </button>
      ))}
    </Options>
  )
}

function SpeakerField({ model }: { readonly model: StenoModel }) {
  const [text, setText] = useState('')
  const term = useDebouncedValue(text.trim(), 300)
  const mandateKey = model.search.vorbitor
  if (mandateKey) {
    return (
      <Chip label="vorbitorul" onClear={() => model.commit({ vorbitor: undefined })}>
        <span className="min-w-0 truncate text-sm font-medium">
          <SpeakerName mandateKey={mandateKey} />
        </span>
      </Chip>
    )
  }
  return (
    <>
      <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Nume: Popescu" aria-label="Vorbitor" autoComplete="off" className={FIELD} />
      {term.length >= 2 ? (
        <SpeakerMatches
          term={term}
          onPick={(next) => {
            setText('')
            model.commit({ vorbitor: next })
          }}
        />
      ) : null}
    </>
  )
}

function Cells<K extends string>({ options, value, onChange }: { readonly options: readonly { readonly key: K; readonly label: string }[]; readonly value: K | undefined; readonly onChange: (key: K | undefined) => void }) {
  return (
    <div className="grid grid-cols-1 gap-1.5">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          onClick={() => onChange(value === option.key ? undefined : option.key)}
          className={cn(CELL, 'w-full text-left', value === option.key && 'border-primary bg-primary/5 font-semibold')}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Every filter of the tab, in the analysis pages' sheet: from the right on a wide screen, from the bottom on a
 * phone. A change applies at once (the address is the state).
 */
export function FilterSheet({ model, open, onOpenChange }: { readonly model: StenoModel; readonly open: boolean; readonly onOpenChange: (open: boolean) => void }) {
  const phone = useIsMobile()
  const { search, view, commit } = model
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={phone ? 'bottom' : 'right'}
        onOpenAutoFocus={(event) => event.preventDefault()}
        closeClassName={SHEET_CLOSE}
        className={cn('flex flex-col gap-0 p-0', phone ? 'max-h-[90vh] rounded-t-2xl' : 'w-full sm:max-w-sm')}
      >
        <div className="flex items-baseline gap-2 border-b px-4 py-3">
          <SheetTitle className="text-base font-semibold">Filtre</SheetTitle>
          {model.activeCount > 0 ? <span className="bg-primary px-1.5 text-xs tabular-nums text-primary-foreground">{model.activeCount}</span> : null}
        </div>
        <div className="min-h-0 flex-1 divide-y overflow-y-auto px-4 py-4">
          <Group title="Cine">
            <Row label="Vorbitor">
              <SpeakerField model={model} />
            </Row>
          </Group>
          <Group title="Unde">
            <Row label="Camera">
              <Cells options={CAMERAS.map((camera) => ({ key: camera, label: cameraLabel(camera) }))} value={search.camera} onChange={(camera) => commit({ camera })} />
            </Row>
          </Group>
          <Group title="Când">
            <Row label="Anul">
              <YearSelect model={model} />
            </Row>
            <Row label="De la">
              <input type="date" aria-label="De la" value={search.from ?? ''} max={search.to ?? undefined} onChange={(event) => commit({ from: event.target.value || undefined })} className={FIELD} />
            </Row>
            <Row label="Până la">
              <input type="date" aria-label="Până la" value={search.to ?? ''} min={search.from ?? undefined} onChange={(event) => commit({ to: event.target.value || undefined })} className={FIELD} />
            </Row>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {view === 'sedinte'
                ? 'Fără interval, lista arată toate ședințele, cele mai recente primele. Un interval are întâietate față de an.'
                : 'Fără vorbitor sau interval, lista arată anul ales. Căutarea în textul integral cere un vorbitor sau un interval de cel mult 3 luni.'}
            </p>
          </Group>
          {/* The availability describes a sitting's capture, so it exists on the sittings view only. */}
          {view === 'sedinte' ? (
            <Group title="Ce se poate citi">
              <Row label="Text">
                <Cells options={AVAILABILITIES.map((availability) => ({ key: availability, label: stenogramAvailabilityLabel(availability) }))} value={search.disponibilitate} onChange={(disponibilitate) => commit({ disponibilitate })} />
              </Row>
              <p className="text-xs leading-relaxed text-muted-foreground">
                „Doar linkul oficial": păstrăm ședința și adresa ei la sursă, dar textul dezbaterii nu este servit aici. Nu înseamnă că ședința nu a avut loc.
              </p>
            </Group>
          ) : null}
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t px-4 py-3">
          <button type="button" onClick={model.clearAll} disabled={model.activeCount === 0 && !model.q} className={cn(TALL, 'border px-3 text-sm hover:bg-muted disabled:opacity-40')}>
            Șterge tot
          </button>
          <button type="button" onClick={() => onOpenChange(false)} className={cn(TALL, 'bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90')}>
            Arată lista
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
