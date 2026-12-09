import { useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { TOUCH } from '@/features/maps-hub/components/maps-parts'
import type { AdvancedMapDatasetDraftRow, AdvancedMapDatasetJsonItem, AdvancedMapDatasetJsonItemType } from '../types'
import { uatLevelLabel } from '../utils/uat-level'

const FIELD = 'text-base sm:text-sm'
/** A one-line field: 44 px on a phone. */
const LINE = `${FIELD} h-11 sm:h-9`
/** The quiet switch („Text | Link | Markdown”). */
const TOGGLE = 'h-10 rounded-md px-3 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:h-7'
const TOGGLE_ON = 'bg-background font-medium text-foreground ring-1 ring-border'
const TOGGLE_OFF = 'text-muted-foreground hover:text-foreground'

const FULL_ADDRESS = /^https?:\/\/\S+\.\S+$/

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

/** The note a row's payload holds, as the form edits it. */
function noteForm(note: AdvancedMapDatasetJsonItem | null): { kind: AdvancedMapDatasetJsonItemType; body: string; label: string } {
  if (note?.type === 'link') return { kind: 'link', body: note.value.url, label: note.value.label ?? '' }
  if (note?.type === 'markdown') return { kind: 'markdown', body: note.value.markdown, label: '' }
  return { kind: 'text', body: note?.value.text ?? '', label: '' }
}

/** The form's note as the row's payload; null for an empty one (the note is removed). */
function notePayload({ kind, body, label }: { kind: AdvancedMapDatasetJsonItemType; body: string; label: string }): AdvancedMapDatasetJsonItem | null {
  const text = body.trim()
  if (text === '') return null
  if (kind === 'link') return { type: 'link', value: { url: text, label: label.trim() === '' ? null : label.trim() } }
  if (kind === 'markdown') return { type: 'markdown', value: { markdown: text } }
  return { type: 'text', value: { text } }
}

/** A UAT's note (its payload): its name in the title, its codes once in the line under it (R13-M13). */
export function SeriesNoteDialog({
  row,
  onApply,
  onClose,
}: Readonly<{ row: AdvancedMapDatasetDraftRow | null; onApply: (sirutaCode: string, note: AdvancedMapDatasetJsonItem | null) => void; onClose: () => void }>) {
  return (
    <Dialog open={row !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md" hideCloseButton>
        {row ? <NoteForm key={row.sirutaCode} row={row} onApply={onApply} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function NoteForm({ row, onApply, onClose }: Readonly<{ row: AdvancedMapDatasetDraftRow; onApply: (sirutaCode: string, note: AdvancedMapDatasetJsonItem | null) => void; onClose: () => void }>) {
  const start = noteForm(row.valueJson)
  const [kind, setKind] = useState(start.kind)
  const [body, setBody] = useState(start.body)
  const [label, setLabel] = useState(start.label)
  const badLink = kind === 'link' && body.trim() !== '' && !FULL_ADDRESS.test(body.trim())
  const { name, sirutaCode } = row
  const facts = [uatLevelLabel(row.levelName), row.countyName, `SIRUTA ${sirutaCode}`].filter(Boolean).join(' · ')
  const kinds: ReadonlyArray<readonly [AdvancedMapDatasetJsonItemType, string]> = [
    ['text', t`Text`],
    ['link', t`Web link`],
    ['markdown', t`Markdown`],
  ]
  const apply = (note: AdvancedMapDatasetJsonItem | null) => {
    onApply(sirutaCode, note)
    onClose()
  }
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!badLink) apply(notePayload({ kind, body, label }))
      }}
    >
      <DialogHeader>
        <DialogTitle>{t`Note · ${name}`}</DialogTitle>
        <DialogDescription>
          <span className="tabular-nums">{facts}</span>. {t`It shows in the UAT’s card on the map.`}
        </DialogDescription>
      </DialogHeader>
      <div role="group" aria-label={t`Kind of note`} className="inline-flex w-fit rounded-lg bg-muted p-1 text-sm">
        {kinds.map(([key, kindName]) => (
          <button key={key} type="button" aria-pressed={kind === key} onClick={() => setKind(key)} className={cn(TOGGLE, kind === key ? TOGGLE_ON : TOGGLE_OFF)}>
            {kindName}
          </button>
        ))}
      </div>
      {kind === 'link' ? (
        <>
          <Field id="series-note-url" label={t`Web address`} error={badLink ? t`Write a full address that starts with https://` : null}>
            <Input
              id="series-note-url"
              value={body}
              onChange={(event) => setBody(event.currentTarget.value)}
              placeholder="https://"
              className={LINE}
              aria-invalid={badLink || undefined}
              aria-describedby={badLink ? 'series-note-url-error' : undefined}
            />
          </Field>
          <Field id="series-note-label" label={t`Link text`} hint={t`optional`}>
            <Input id="series-note-label" value={label} onChange={(event) => setLabel(event.currentTarget.value)} className={LINE} />
          </Field>
        </>
      ) : (
        <Field id="series-note-body" label={kind === 'markdown' ? t`Text (Markdown)` : t`Text`} hideLabel>
          <Textarea id="series-note-body" rows={4} value={body} onChange={(event) => setBody(event.currentTarget.value)} className={FIELD} />
        </Field>
      )}
      <DialogFooter className="gap-2 sm:justify-between">
        {row.valueJson ? (
          <Button type="button" variant="ghost" className={cn(TOUCH, 'text-destructive hover:text-destructive')} onClick={() => apply(null)}>
            {t`Delete the note`}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" className={TOUCH} onClick={onClose}>
            {t`Cancel`}
          </Button>
          <Button type="submit" className={TOUCH}>
            {t`Apply`}
          </Button>
        </div>
      </DialogFooter>
    </form>
  )
}
