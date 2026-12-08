import { useMemo, useState, type ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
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
  parseValue,
  plural,
  tidyValue,
  type NoteKind,
  type RowNote,
  type SeriesContent,
  type SeriesSummary,
  type Uat,
} from './pages.model'
import { Dot, VisibilityMark, When } from './pages.parts'

const FIELD = 'text-base sm:text-sm'

function Field({ id, label, hint, error, children }: Readonly<{ id: string; label: string; hint?: string; error?: string | null; children: ReactNode }>) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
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
  titleError,
  onOpenChange,
  onChange,
  onEditStart,
  onEditEnd,
}: Readonly<{
  open: boolean
  content: SeriesContent
  summary: SeriesSummary | null
  titleError: string | null
  onOpenChange: (open: boolean) => void
  onChange: (patch: Partial<SeriesContent>) => void
  onEditStart: () => void
  onEditEnd: () => void
}>) {
  const shared = summary !== null && content.visibility !== 'private' && summary.publicId !== null
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md" closeClassName="top-3 right-3 size-11 inline-flex items-center justify-center sm:size-8">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>Detalii</SheetTitle>
          <SheetDescription className="sr-only">Titlul, unitatea, descrierea și cine vede seria.</SheetDescription>
        </SheetHeader>
        <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-5" onFocus={onEditStart} onBlur={onEditEnd}>
          <Field id="proto-c-title" label="Titlu" hint="obligatoriu" error={titleError}>
            <Input
              id="proto-c-title"
              value={content.title}
              autoFocus={titleError !== null}
              aria-invalid={titleError !== null || undefined}
              aria-describedby={titleError ? 'proto-c-title-error' : undefined}
              placeholder="ex. Cheltuieli cu asistența socială, 2024"
              onChange={(event) => onChange({ title: event.currentTarget.value })}
              className={cn(FIELD, titleError && 'border-status-blocked-fg')}
            />
          </Field>
          <Field id="proto-c-unit" label="Unitate" hint="apare o dată, în capul coloanei de valori">
            <Input id="proto-c-unit" value={content.unit} placeholder="ex. lei/locuitor, %, secții" onChange={(event) => onChange({ unit: event.currentTarget.value })} className={FIELD} />
          </Field>
          <Field id="proto-c-description" label="Descriere" hint="o frază: ce măsoară și de unde vine">
            <Textarea id="proto-c-description" rows={3} value={content.description} onChange={(event) => onChange({ description: event.currentTarget.value })} className={FIELD} />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">Cine o vede</legend>
            {(['private', 'unlisted', 'public'] as const).map((key) => (
              <label key={key} className={cn('flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5', content.visibility === key && 'border-foreground/60')}>
                <input type="radio" name="proto-c-visibility" value={key} checked={content.visibility === key} onChange={() => onChange({ visibility: key })} className="mt-1 size-4 accent-[hsl(var(--primary))]" />
                <span className="grid gap-0.5">
                  <VisibilityMark visibility={key} className="text-sm font-medium" />
                  <span className="text-xs text-muted-foreground">{VISIBILITY_MEANING[key]}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Field id="proto-c-markdown" label="Text despre serie" hint="Markdown, opțional">
            <Textarea id="proto-c-markdown" rows={5} value={content.markdown} onChange={(event) => onChange({ markdown: event.currentTarget.value })} className={FIELD} />
          </Field>
          {summary ? (
            <div className="grid gap-1 border-t pt-4 text-xs text-muted-foreground">
              <p className="flex flex-wrap items-center gap-x-1.5">
                <span>Folosită în {summary.referenceCount === 0 ? 'nicio hartă' : plural(summary.referenceCount, 'hartă', 'hărți')}</span>
                <Dot />
                <span>
                  creată <When iso={summary.createdAt} />
                </span>
              </p>
              {shared ? (
                <a href={`/maps/datasets/public/${summary.publicId}`} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-foreground underline underline-offset-4">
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
      <DialogContent className="sm:max-w-md">{uat ? <NoteForm key={uat.siruta} uat={uat} note={note} onClose={onClose} onApply={onApply} /> : null}</DialogContent>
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
      <div role="group" aria-label="Felul notei" className="inline-flex w-fit rounded-md border p-0.5 text-sm">
        {NOTE_KINDS.map(([key, name]) => (
          <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)} className={cn('h-10 rounded px-3 sm:h-8', kind === key ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground')}>
            {name}
          </button>
        ))}
      </div>
      {kind === 'link' ? (
        <>
          <Field id="proto-c-note-url" label="Adresa" error={badLink ? 'Scrie o adresă întreagă, care începe cu https://' : null}>
            <Input id="proto-c-note-url" value={body} onChange={(event) => setBody(event.currentTarget.value)} placeholder="https://" className={FIELD} aria-invalid={badLink || undefined} />
          </Field>
          <Field id="proto-c-note-label" label="Textul linkului" hint="opțional">
            <Input id="proto-c-note-label" value={label} onChange={(event) => setLabel(event.currentTarget.value)} className={FIELD} />
          </Field>
        </>
      ) : (
        <Field id="proto-c-note-body" label={kind === 'markdown' ? 'Text (Markdown)' : 'Text'}>
          <Textarea id="proto-c-note-body" rows={4} value={body} onChange={(event) => setBody(event.currentTarget.value)} className={FIELD} />
        </Field>
      )}
      <DialogFooter className="gap-2 sm:justify-between">
        {note ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive"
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
          <Button type="button" variant="ghost" onClick={onClose}>
            Anulează
          </Button>
          <Button type="submit">Aplică</Button>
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
      if (parseValue(value) === null) return { line, raw, siruta: null, value, problem: `„${value}” nu e un număr` }
      if (/^\d+$/.test(place)) {
        return bySiruta.has(place) ? { line, raw, siruta: place, value: tidyValue(value), problem: null } : { line, raw, siruta: null, value, problem: `SIRUTA ${place} nu e în lista UAT-urilor` }
      }
      const [name, county] = place.split(',').map((part) => part.trim())
      const candidates = (byName.get(foldText(name)) ?? []).filter((uat) => !county || foldText(uat.county) === foldText(county))
      if (candidates.length === 1) return { line, raw, siruta: candidates[0].siruta, value: tidyValue(value), problem: null }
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
  const good = parsed.filter((line) => line.siruta !== null)
  const bad = parsed.filter((line) => line.problem !== null)
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Importă valori</DialogTitle>
          <DialogDescription>Câte un rând pe UAT: codul SIRUTA sau numele, apoi valoarea (despărțite de Tab sau „;”). Zecimalele pot avea virgulă.</DialogDescription>
        </DialogHeader>
        <div role="group" aria-label="De unde" className="inline-flex w-fit rounded-md border p-0.5 text-sm">
          {(['paste', 'file'] as const).map((key) => (
            <button key={key} type="button" aria-pressed={source === key} onClick={() => setSource(key)} className={cn('h-10 rounded px-3 sm:h-8', source === key ? 'bg-muted font-medium' : 'text-muted-foreground hover:text-foreground')}>
              {key === 'paste' ? 'Lipește' : 'Din fișier'}
            </button>
          ))}
        </div>
        {source === 'paste' ? (
          <Textarea
            aria-label="Rândurile de importat"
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
            <p>
              <span className="font-medium">{plural(good.length, 'rând recunoscut', 'rânduri recunoscute')}</span>
              {bad.length > 0 ? (
                <>
                  {' · '}
                  <button type="button" className="text-status-blocked-fg underline underline-offset-4" onClick={() => setShowProblems((shown) => !shown)}>
                    {plural(bad.length, 'rând nerecunoscut', 'rânduri nerecunoscute')}
                  </button>
                </>
              ) : null}
            </p>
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
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.currentTarget.checked)} className="size-4" />
                Înlocuiește valorile pe care le ai deja la aceleași UAT-uri
              </label>
            ) : null}
          </div>
        ) : null}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            Anulează
          </Button>
          <Button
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
      <DialogContent className="sm:max-w-md">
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
          <Button variant="ghost" onClick={onClose}>
            Închide
          </Button>
          <Button variant="outline" onClick={onKeep}>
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
            Ai {plural(changes, 'modificare nesalvată', 'modificări nesalvate')} la „{title}”. Hărțile care o folosesc arată încă valorile salvate.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel>Rămâi</AlertDialogCancel>
          <Button variant="outline" className="text-destructive hover:text-destructive" onClick={onDiscard}>
            Pleacă fără să salvezi
          </Button>
          <Button onClick={onSaveAndLeave}>Salvează și pleacă</Button>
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
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <Button className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={onConfirm}>
            {action}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

