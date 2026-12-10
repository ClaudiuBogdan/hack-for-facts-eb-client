import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { VisibilityMark, When } from '@/features/maps-hub/components/maps-parts'
import { usePrivateLocked } from '@/features/maps-hub/data/private-lock'
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search'
import type { AdvancedMapDatasetVisibility } from '../types'

const FIELD = 'text-base sm:text-sm'
/** A one-line field: 44 px on a phone. */
const LINE = `${FIELD} h-11 sm:h-9`

/** What „Detalii” edits: the series' words and who sees it. */
export interface SeriesMetadata {
  readonly title: string
  readonly unit: string
  readonly description: string
  readonly markdown: string
  readonly visibility: AdvancedMapDatasetVisibility
}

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

function visibilityMeaning(visibility: AdvancedMapDatasetVisibility): string {
  switch (visibility) {
    case 'private':
      return t`Only you see it.`
    case 'unlisted':
      return t`Anyone with the link sees it; it is not listed.`
    case 'public':
      return t`It is listed among the public series; anyone can use it.`
  }
}

/**
 * „Detalii”: the series' title, unit, description, visibility and long text, in a side sheet so the values get the
 * page's width. Changes apply as they are typed (the draft is the source); „Gata” only closes. The title is the one
 * required field: Save on an untitled series opens this sheet with the field marked (R13-I17, R13-I11).
 */
export function SeriesDetailsSheet({
  open,
  metadata,
  saved,
  datasetId,
  titleError,
  onOpenChange,
  onChange,
  onEditStart,
  onEditEnd,
}: Readonly<{
  open: boolean
  metadata: SeriesMetadata
  /** A saved series' facts; null for a new one. */
  saved: { createdAt: string; publicId: string | null } | null
  datasetId: string | null
  titleError: string | null
  onOpenChange: (open: boolean) => void
  onChange: (patch: Partial<SeriesMetadata>) => void
  onEditStart: () => void
  onEditEnd: () => void
}>) {
  const lang = useMapsLangSearch()
  // A public map uses the series, so the server refused „Privată”: shown disabled, with the reason.
  const lockedPrivate = usePrivateLocked(datasetId)
  const publicId = saved !== null && metadata.visibility !== 'private' ? saved.publicId : null
  const [longText, setLongText] = useState(false)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md" closeClassName="top-3 right-3 size-11 inline-flex items-center justify-center sm:size-8">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>{t`Details`}</SheetTitle>
          <SheetDescription className="sr-only">{t`The title, unit, description and who sees the series.`}</SheetDescription>
        </SheetHeader>
        <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-5" onFocus={onEditStart} onBlur={onEditEnd}>
          <Field id="series-title" label={t`Title`} error={titleError}>
            <Input
              id="series-title"
              value={metadata.title}
              autoFocus={titleError !== null}
              aria-invalid={titleError !== null || undefined}
              aria-describedby={titleError ? 'series-title-error' : undefined}
              placeholder={t`e.g. Social assistance spending, 2024`}
              onChange={(event) => onChange({ title: event.currentTarget.value })}
              className={cn(LINE, titleError && 'border-status-blocked-fg')}
            />
          </Field>
          <Field id="series-unit" label={t`Unit`}>
            <Input id="series-unit" value={metadata.unit} placeholder={t`e.g. lei/inhabitant, %, polling stations`} onChange={(event) => onChange({ unit: event.currentTarget.value })} className={LINE} />
          </Field>
          <Field id="series-description" label={t`Description`}>
            <Textarea
              id="series-description"
              rows={3}
              placeholder={t`What it measures and where it comes from, in one sentence.`}
              value={metadata.description}
              onChange={(event) => onChange({ description: event.currentTarget.value })}
              className={FIELD}
            />
          </Field>
          <fieldset className="grid gap-0.5">
            <legend className="mb-1 text-sm font-medium">{t`Who sees it`}</legend>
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
                    name="series-visibility"
                    value={key}
                    checked={metadata.visibility === key}
                    disabled={locked}
                    onChange={() => onChange({ visibility: key })}
                    className="mt-1 size-4 accent-primary dark:scheme-dark"
                  />
                  <span className="grid gap-0.5">
                    <VisibilityMark visibility={key} className={cn('text-sm font-medium', locked && 'text-muted-foreground')} />
                    <span className="text-xs text-muted-foreground">{locked ? t`A public map uses it, so it can't be private.` : visibilityMeaning(key)}</span>
                  </span>
                </label>
              )
            })}
          </fieldset>
          {metadata.markdown !== '' || longText ? (
            <Field id="series-markdown" label={t`Text about the series`} hint="Markdown">
              <Textarea
                id="series-markdown"
                rows={5}
                // A marked title keeps the cursor, even if the long text was opened before.
                autoFocus={longText && metadata.markdown === '' && titleError === null}
                value={metadata.markdown}
                onChange={(event) => onChange({ markdown: event.currentTarget.value })}
                className={FIELD}
              />
            </Field>
          ) : (
            <button
              type="button"
              onClick={() => setLongText(true)}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground underline decoration-muted-foreground/40 underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
            >
              {t`Add a longer text about the series`}
            </button>
          )}
          {saved ? (
            <div className="grid gap-1 border-t pt-4 text-xs text-muted-foreground">
              <p>
                {t`Created`} <When iso={saved.createdAt} />
              </p>
              {publicId ? (
                <Link
                  to="/maps/datasets/public/$publicId"
                  params={{ publicId }}
                  search={lang}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 w-fit items-center gap-1 rounded-sm text-foreground underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-0"
                >
                  {t`Open the public page`}
                  <ExternalLink className="size-3" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="border-t px-5 py-3">
          <Button className="h-11 w-full sm:h-9" onClick={() => onOpenChange(false)}>
            {t`All done`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
