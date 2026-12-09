import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { ChevronRight, ExternalLink } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
  VISIBILITY_MEANING,
  foldText,
  formatAge,
  plural,
  type MapSummary,
  type NoteKind,
  type RowNote,
  type SeriesContent,
  type SeriesSummary,
  type Uat,
} from './pages.model'
import { ScreenLink } from './pages.nav'
import { readNumber } from './pages.number'
import { TOUCH, VisibilityMark, When } from './pages.parts'

const FIELD = 'text-base sm:text-sm'
/** A one-line field: 44 px on a phone. */
const LINE = `${FIELD} h-11 sm:h-9`
/** A two-way toggle inside a dialog („Text | Link | Markdown”, „Lipește | Din fișier”). */
const TOGGLE = 'h-10 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-7'
const TOGGLE_TRACK = 'inline-flex w-fit rounded-lg bg-muted p-1 text-sm'
const TOGGLE_ON = 'bg-background font-medium text-foreground ring-1 ring-border'
const TOGGLE_OFF = 'text-muted-foreground hover:text-foreground'

function Field({ id, label, hint, error, hideLabel, children }: Readonly<{ id: string; label: string; hint?: string; error?: string | null; hideLabel?: boolean; children: ReactNode }>) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'text-sm font-medium'}>
        {label}
        {hint ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">{hint}</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-status-blocked-fg">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/**
 * „Detalii”: the series' title, unit, description, visibility and long text, in a side sheet so the values get the
 * page's width. Changes apply as they are typed (the draft is the source); „Gata” only closes. The title is the one
 * required field: Save on an untitled series opens this sheet with the field marked (R13-I17, R13-I11).
 */
export function DetailsSheet({
  open,
  content,
  summary,
  lockedPrivate,
  titleError,
  onOpenChange,
  onChange,
  onEditStart,
  onEditEnd,
}: Readonly<{
  open: boolean
  content: SeriesContent
  summary: SeriesSummary | null
  /** A public map uses the series, so the server refuses „Privată” (from A): shown disabled, with the reason. */
  lockedPrivate: boolean
  titleError: string | null
  onOpenChange: (open: boolean) => void
  onChange: (patch: Partial<SeriesContent>) => void
  onEditStart: () => void
  onEditEnd: () => void
}>) {
  const shared = summary !== null && content.visibility !== 'private' && summary.publicId !== null
  const [longText, setLongText] = useState(false)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md" closeClassName="top-3 right-3 size-11 inline-flex items-center justify-center sm:size-8">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>Detalii</SheetTitle>
          <SheetDescription className="sr-only">Titlul, unitatea, descrierea și cine vede seria.</SheetDescription>
        </SheetHeader>
        <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-5" onFocus={onEditStart} onBlur={onEditEnd}>
          <Field id="maps-title" label="Titlu" error={titleError}>
            <Input
              id="maps-title"
              value={content.title}
              autoFocus={titleError !== null}
              aria-invalid={titleError !== null || undefined}
              aria-describedby={titleError ? 'maps-title-error' : undefined}
              placeholder="ex. Cheltuieli cu asistența socială, 2024"
              onChange={(event) => onChange({ title: event.currentTarget.value })}
              className={cn(LINE, titleError && 'border-status-blocked-fg')}
            />
          </Field>
          <Field id="maps-unit" label="Unitate">
            <Input id="maps-unit" value={content.unit} placeholder="ex. lei/locuitor, %, secții" onChange={(event) => onChange({ unit: event.currentTarget.value })} className={LINE} />
          </Field>
          <Field id="maps-description" label="Descriere">
            <Textarea id="maps-description" rows={3} placeholder="Ce măsoară și de unde vine, într-o frază." value={content.description} onChange={(event) => onChange({ description: event.currentTarget.value })} className={FIELD} />
          </Field>
          <fieldset className="grid gap-0.5">
            <legend className="mb-1 text-sm font-medium">Cine o vede</legend>
            {(['private', 'unlisted', 'public'] as const).map((key) => {
              const locked = key === 'private' && lockedPrivate
              return (
                <label
                  key={key}
                  className={cn(
                    '-mx-2 flex items-start gap-3 rounded-md px-2 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                    locked ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-muted/50',
                  )}
                >
                  <input
                    type="radio"
                    name="maps-visibility"
                    value={key}
                    checked={content.visibility === key}
                    disabled={locked}
                    onChange={() => onChange({ visibility: key })}
                    className="mt-1 size-4 accent-primary dark:scheme-dark"
                  />
                  <span className="grid gap-0.5">
                    <VisibilityMark visibility={key} className={cn('text-sm font-medium', locked && 'text-muted-foreground')} />
                    <span className="text-xs text-muted-foreground">{locked ? 'O hartă publică o folosește, deci nu poate fi privată.' : VISIBILITY_MEANING[key]}</span>
                  </span>
                </label>
              )
            })}
          </fieldset>
          {content.markdown !== '' || longText ? (
            <Field id="maps-markdown" label="Text despre serie" hint="Markdown">
              <Textarea id="maps-markdown" rows={5} autoFocus={longText && content.markdown === ''} value={content.markdown} onChange={(event) => onChange({ markdown: event.currentTarget.value })} className={FIELD} />
            </Field>
          ) : (
            <button
              type="button"
              onClick={() => setLongText(true)}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
            >
              Adaugă un text mai lung despre serie
            </button>
          )}
          {summary ? (
            <div className="grid gap-1 border-t pt-4 text-xs text-muted-foreground">
              <p>
                Creată <When iso={summary.createdAt} />
              </p>
              {shared ? (
                <a href={`/maps/datasets/public/${summary.publicId}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 w-fit items-center gap-1 rounded-sm text-foreground underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0">
                  Deschide pagina publică
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="border-t px-5 py-3">
          <Button className="h-11 w-full sm:h-9" onClick={() => onOpenChange(false)}>
            Gata
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

const NOTE_KINDS: ReadonlyArray<readonly [NoteKind, string]> = [
  ['text', 'Text'],
  ['link', 'Link'],
  ['markdown', 'Markdown'],
]

/** A UAT's note (today's "payload"): its name in the title, its codes once in the line under it (R13-M13). */
export function NoteDialog({
  uat,
  note,
  onClose,
  onApply,
}: Readonly<{ uat: Uat | null; note: RowNote | undefined; onClose: () => void; onApply: (siruta: string, note: RowNote | null) => void }>) {
  return (
    <Dialog open={uat !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        {uat ? <NoteForm key={uat.siruta} uat={uat} note={note} onClose={onClose} onApply={onApply} /> : null}</DialogContent>
    </Dialog>
  )
}

function NoteForm({ uat, note, onClose, onApply }: Readonly<{ uat: Uat; note: RowNote | undefined; onClose: () => void; onApply: (siruta: string, note: RowNote | null) => void }>) {
  const [kind, setKind] = useState<NoteKind>(note?.kind ?? 'text')
  const [body, setBody] = useState(note?.text ?? '')
  const [label, setLabel] = useState(note?.label ?? '')
  const badLink = kind === 'link' && body.trim() !== '' && !/^https?:\/\/\S+\.\S+/.test(body.trim())
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (badLink) return
        onApply(uat.siruta, body.trim() === '' ? null : { kind, text: body.trim(), label: kind === 'link' && label.trim() ? label.trim() : undefined })
        onClose()
      }}
    >
      <DialogHeader>
        <DialogTitle>Notă · {uat.name}</DialogTitle>
        <DialogDescription>
          {uat.level} · {uat.county} · SIRUTA <span className="tabular-nums">{uat.siruta}</span>. Apare în fișa UAT-ului pe hartă.
        </DialogDescription>
      </DialogHeader>
      <div role="group" aria-label="Felul notei" className={TOGGLE_TRACK}>
        {NOTE_KINDS.map(([key, name]) => (
          <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)} className={cn(TOGGLE, kind === key ? TOGGLE_ON : TOGGLE_OFF)}>
            {name}
          </button>
        ))}
      </div>
      {kind === 'link' ? (
        <>
          <Field id="maps-note-url" label="Adresa" error={badLink ? 'Scrie o adresă întreagă, care începe cu https://' : null}>
            <Input id="maps-note-url" value={body} onChange={(event) => setBody(event.currentTarget.value)} placeholder="https://" className={LINE} aria-invalid={badLink || undefined} />
          </Field>
          <Field id="maps-note-label" label="Textul linkului" hint="opțional">
            <Input id="maps-note-label" value={label} onChange={(event) => setLabel(event.currentTarget.value)} className={LINE} />
          </Field>
        </>
      ) : (
        <Field id="maps-note-body" label={kind === 'markdown' ? 'Text (Markdown)' : 'Text'} hideLabel>
          <Textarea id="maps-note-body" rows={4} value={body} onChange={(event) => setBody(event.currentTarget.value)} className={FIELD} />
        </Field>
      )}
      <DialogFooter className="gap-2 sm:justify-between">
        {note ? (
          <Button
            type="button"
            variant="ghost"
            className={cn(TOUCH, 'text-destructive hover:text-destructive')}
            onClick={() => {
              onApply(uat.siruta, null)
              onClose()
            }}
          >
            Șterge nota
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" className={TOUCH} onClick={onClose}>
            Anulează
          </Button>
          <Button type="submit" className={TOUCH}>
            Aplică
          </Button>
        </div>
      </DialogFooter>
    </form>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Import

interface ParsedLine {
  readonly line: number
  readonly raw: string
  readonly siruta: string | null
  readonly value: string
  readonly problem: string | null
}

/** One line per UAT: a SIRUTA code or a name (with the county when the name repeats), a tab or „;”, the value. */
export function parsePaste(textValue: string, directory: readonly Uat[]): readonly ParsedLine[] {
  const bySiruta = new Map(directory.map((uat) => [uat.siruta, uat]))
  const byName = new Map<string, Uat[]>()
  for (const uat of directory) {
    const key = foldText(uat.name)
    byName.set(key, [...(byName.get(key) ?? []), uat])
  }
  return textValue
    .split('\n')
    .map((raw, index) => ({ raw: raw.trim(), line: index + 1 }))
    .filter(({ raw }) => raw !== '')
    .map(({ raw, line }) => {
      const cut = raw.includes('\t') ? raw.lastIndexOf('\t') : raw.lastIndexOf(';')
      if (cut < 0) return { line, raw, siruta: null, value: '', problem: 'lipsește valoarea (pune un Tab sau „;” înaintea ei)' }
      const place = raw.slice(0, cut).trim()
      const value = raw.slice(cut + 1).trim()
      const number = readNumber({ text: value })
      if (number === null) return { line, raw, siruta: null, value, problem: `„${value}” nu e un număr` }
      if (/^\d+$/.test(place)) {
        return bySiruta.has(place) ? { line, raw, siruta: place, value: number.display, problem: null } : { line, raw, siruta: null, value, problem: `SIRUTA ${place} nu e în lista UAT-urilor` }
      }
      const [name, county] = place.split(',').map((part) => part.trim())
      const candidates = (byName.get(foldText(name)) ?? []).filter((uat) => !county || foldText(uat.county) === foldText(county))
      if (candidates.length === 1) return { line, raw, siruta: candidates[0].siruta, value: number.display, problem: null }
      if (candidates.length > 1) return { line, raw, siruta: null, value, problem: `${candidates.length} UAT-uri se numesc „${name}”: adaugă județul („${name}, Iași”) sau codul SIRUTA` }
      return { line, raw, siruta: null, value, problem: `nu găsesc UAT-ul „${place}”` }
    })
}

export function samplePaste(directory: readonly Uat[]): string {
  const picks = directory.filter((_, index) => index % 263 === 7).slice(0, 10)
  const lines = picks.map((uat, index) => `${uat.siruta}\t${(index * 7.25 + 3).toFixed(2).replace('.', ',')}`)
  return [...lines, 'Victoria\t12', 'Sânpetru, Brașov\t4,5', 'Atlantida\t3'].join('\n')
}

export function ImportDialog({
  open,
  directory,
  filledCount,
  onClose,
  onImport,
}: Readonly<{ open: boolean; directory: readonly Uat[]; filledCount: number; onClose: () => void; onImport: (rows: ReadonlyArray<readonly [string, string]>, overwrite: boolean) => void }>) {
  const [source, setSource] = useState<'paste' | 'file'>('paste')
  const [pasted, setPasted] = useState('')
  const [overwrite, setOverwrite] = useState(true)
  const [showProblems, setShowProblems] = useState(false)
  const parsed = useMemo(() => parsePaste(pasted, directory), [pasted, directory])
  const bySiruta = useMemo(() => new Map(directory.map((uat) => [uat.siruta, uat])), [directory])
  const good = parsed.filter((line) => line.siruta !== null)
  const bad = parsed.filter((line) => line.problem !== null)
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" hideCloseButton>
        <DialogHeader>
          <DialogTitle>Importă valori</DialogTitle>
          <DialogDescription>Câte un rând pe UAT: codul SIRUTA sau numele, apoi valoarea (despărțite de Tab sau „;”). Zecimalele pot avea virgulă.</DialogDescription>
        </DialogHeader>
        <div role="group" aria-label="De unde" className={TOGGLE_TRACK}>
          {(['paste', 'file'] as const).map((key) => (
            <button key={key} type="button" aria-pressed={source === key} onClick={() => setSource(key)} className={cn(TOGGLE, source === key ? TOGGLE_ON : TOGGLE_OFF)}>
              {key === 'paste' ? 'Lipește' : 'Din fișier'}
            </button>
          ))}
        </div>
        {source === 'paste' ? (
          <Textarea
            aria-label="Rândurile de importat"
            autoFocus
            rows={8}
            value={pasted}
            onChange={(event) => setPasted(event.currentTarget.value)}
            placeholder={'100004\t12,5\nVictoria, Iași\t8'}
            className={FIELD}
          />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-8 text-center text-sm">
            <p className="text-muted-foreground">Un fișier CSV sau Excel, cu aceleași două coloane.</p>
            <Button
              variant="outline"
              className="h-11 sm:h-9"
              onClick={() => {
                setPasted(samplePaste(directory))
                setSource('paste')
              }}
            >
              Alege un fișier
            </Button>
          </div>
        )}
        {parsed.length > 0 ? (
          <div className="grid gap-2 text-sm" aria-live="polite">
            <p className="flex flex-wrap items-center gap-x-3">
              <span className="font-medium">{plural(good.length, 'rând recunoscut', 'rânduri recunoscute')}</span>
              {bad.length > 0 ? (
                <>
                  <button
                    type="button"
                    aria-expanded={showProblems}
                    className="inline-flex min-h-11 items-center rounded-sm text-status-blocked-fg underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
                    onClick={() => setShowProblems((shown) => !shown)}
                  >
                    {plural(bad.length, 'rând nerecunoscut', 'rânduri nerecunoscute')}
                  </button>
                </>
              ) : null}
            </p>
            {good.length > 0 ? (
              // What was understood, as the grid will show it („1.234” → 1234, „12.5” → 12,5): decision 5, for a paste.
              <ul aria-label="Cum am citit primele rânduri" className="grid gap-0.5 rounded-md bg-muted/50 px-3 py-2 text-xs">
                {good.slice(0, 3).map((line) => {
                  const uat = line.siruta ? bySiruta.get(line.siruta) : undefined
                  return (
                    <li key={line.line} className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-muted-foreground">
                        {uat?.name}, {uat?.county}
                      </span>
                      <span className="tabular-nums">{line.value}</span>
                    </li>
                  )
                })}
                {good.length > 3 ? <li className="text-muted-foreground">și încă {plural(good.length - 3, 'rând', 'rânduri')}</li> : null}
              </ul>
            ) : null}
            {showProblems && bad.length > 0 ? (
              <ul className="grid gap-1 rounded-md border px-3 py-2 text-xs">
                {bad.map((line) => (
                  <li key={line.line}>
                    <span className="text-muted-foreground tabular-nums">rândul {line.line}:</span> {line.problem}
                  </li>
                ))}
              </ul>
            ) : null}
            {filledCount > 0 ? (
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-0">
                <input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.currentTarget.checked)} className="size-4 accent-primary dark:scheme-dark" />
                Înlocuiește valorile pe care le ai deja la aceleași UAT-uri
              </label>
            ) : null}
          </div>
        ) : null}
        <DialogFooter className="gap-2">
          <Button variant="ghost" className={TOUCH} onClick={onClose}>
            Anulează
          </Button>
          <Button
            className={TOUCH}
            disabled={good.length === 0}
            onClick={() => {
              onImport(
                good.map((line) => [line.siruta ?? '', line.value] as const),
                overwrite,
              )
              setPasted('')
              onClose()
            }}
          >
            {good.length === 0 ? 'Importă' : `Importă ${plural(good.length, 'valoare', 'valori')}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Local versions (today's „Instantanee”)

export interface LocalVersion {
  readonly at: string
  readonly content: SeriesContent
  readonly kind: 'auto' | 'manual'
}

export function HistoryDialog({
  open,
  versions,
  onClose,
  onKeep,
  onRestore,
}: Readonly<{ open: boolean; versions: readonly LocalVersion[]; onClose: () => void; onKeep: () => void; onRestore: (version: LocalVersion) => void }>) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        <DialogHeader>
          <DialogTitle>Versiuni în acest browser</DialogTitle>
          <DialogDescription>Le păstrează doar browserul acesta, ca plasă de siguranță. Nu sunt versiunile salvate ale seriei.</DialogDescription>
        </DialogHeader>
        <ul className="-mx-2 max-h-72 divide-y overflow-y-auto">
          {versions.map((version) => (
            <li key={version.at} className="flex items-center gap-3 px-2 py-2">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{formatAge(version.at)}</p>
                <p className="text-xs text-muted-foreground">
                  {plural(Object.keys(version.content.values).length, 'valoare', 'valori')} · {version.kind === 'auto' ? 'automat' : 'păstrată de tine'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-11 sm:h-8"
                onClick={() => {
                  onRestore(version)
                  onClose()
                }}
              >
                Revino la ea
              </Button>
            </li>
          ))}
        </ul>
        <DialogFooter className="gap-2">
          <Button variant="ghost" className={TOUCH} onClick={onClose}>
            Închide
          </Button>
          <Button variant="outline" className={TOUCH} onClick={onKeep}>
            Păstrează versiunea de acum
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Leave and delete

/** Leaving a saved series with changes. A new series never asks: its draft is kept (and listed) in this browser. */
export function LeaveDialog({
  open,
  title,
  changes,
  onStay,
  onDiscard,
  onSaveAndLeave,
}: Readonly<{ open: boolean; title: string; changes: number; onStay: () => void; onDiscard: () => void; onSaveAndLeave: () => void }>) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next ? undefined : onStay())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Pleci fără să salvezi?</AlertDialogTitle>
          <AlertDialogDescription>
            Ai {plural(changes, 'modificare nesalvată', 'modificări nesalvate')} la „{title}”.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className={TOUCH}>Rămâi</AlertDialogCancel>
          <Button variant="ghost" className={cn(TOUCH, 'text-destructive hover:text-destructive')} onClick={onDiscard}>
            Pleacă fără să salvezi
          </Button>
          <Button className={TOUCH} onClick={onSaveAndLeave}>
            Salvează și pleacă
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function DeleteDialog({
  open,
  title,
  question,
  detail,
  action,
  onCancel,
  onConfirm,
}: Readonly<{ open: boolean; title: string; question: string; detail: string; action: string; onCancel: () => void; onConfirm: () => void }>) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{question}</AlertDialogTitle>
          <AlertDialogDescription>
            „{title}” {detail}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className={TOUCH}>Anulează</AlertDialogCancel>
          <Button className={cn(TOUCH, 'bg-destructive text-destructive-foreground hover:bg-destructive/90')} onClick={onConfirm}>
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** From A: the server refuses to delete a series that maps still use, so say which instead of offering a delete that
 * fails. Each map is a link; `onOpenMap` lets the series page ask first when it has unsaved changes. */
export function InUseDialog({
  series,
  maps,
  onClose,
  onOpenMap,
}: Readonly<{ series: SeriesSummary | null; maps: readonly MapSummary[]; onClose: () => void; onOpenMap?: (event: MouseEvent<HTMLAnchorElement>, map: MapSummary) => void }>) {
  const count = series?.referenceCount ?? 0
  return (
    <Dialog open={series !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        <DialogHeader>
          <DialogTitle>Seria e folosită în {plural(count, 'hartă', 'hărți')}</DialogTitle>
          <DialogDescription>
            „{series?.title}” se poate șterge după ce o scoți din {count === 1 ? 'această hartă' : 'aceste hărți'}.
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-md border">
          {maps.map((map) => (
            <li key={map.id}>
              <ScreenLink
                screen="map"
                params={{ id: map.id }}
                onClick={onOpenMap ? (event) => onOpenMap(event, map) : undefined}
                className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="min-w-0 flex-1 truncate">{map.title}</span>
                <VisibilityMark visibility={map.state} className="shrink-0 text-xs text-muted-foreground" />
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </ScreenLink>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" className={TOUCH} onClick={onClose}>
            Închide
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
