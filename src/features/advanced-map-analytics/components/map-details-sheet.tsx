import { t } from '@lingui/core/macro'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { TOUCH, VisibilityMark } from '@/features/maps-hub/components/maps-parts'

const FIELD = 'text-base sm:text-sm'
/** A one-line field: 44 px on a phone. */
const LINE = `${FIELD} h-11 sm:h-9`

type MapVisibility = 'private' | 'public'

function visibilityMeaning(visibility: MapVisibility): string {
  return visibility === 'private' ? t`Only you see and edit it.` : t`Anyone with the link sees it; only you edit it.`
}

/**
 * „Detalii” (R13, Task 11): the map's title and description, applied as they are typed (Save keeps them), and who sees
 * it, which applies at once on the server (the page sends it); with the public link while the map is public. A side
 * sheet, the series page's, in place of „Setări hartă” and „Despre hartă”.
 */
export function MapDetailsSheet({
  open,
  title,
  titleError,
  description,
  visibility,
  visibilityBusy,
  publicUrl,
  publicNote,
  onOpenChange,
  onChange,
  onEditStart,
  onEditEnd,
  onVisibilityChange,
  onCopyLink,
}: Readonly<{
  open: boolean
  /** As typed; empty for an untitled map. */
  title: string
  /** Why Save refused: the map has no title. The field takes the focus and says it. */
  titleError: string | null
  description: string
  /** As the server has it. */
  visibility: MapVisibility
  /** A change of who sees it is under way. */
  visibilityBusy: boolean
  /** The public map's address, while the saved map is public. */
  publicUrl: string | null
  /** Why the map can't be public as it stands (its private series), in today's words. */
  publicNote: string | null
  onOpenChange: (open: boolean) => void
  onChange: (patch: Partial<{ title: string; description: string }>) => void
  onEditStart: () => void
  onEditEnd: () => void
  onVisibilityChange: (visibility: MapVisibility) => void
  onCopyLink: () => void
}>) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md" closeClassName="top-3 right-3 size-11 inline-flex items-center justify-center sm:size-8">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>{t`Details`}</SheetTitle>
          <SheetDescription className="sr-only">{t`The title, the description and who sees the map.`}</SheetDescription>
        </SheetHeader>
        <div className="grid flex-1 content-start gap-5 overflow-y-auto px-5 py-5">
          <div className="grid gap-1.5" onFocus={onEditStart} onBlur={onEditEnd}>
            <label htmlFor="map-details-title" className="text-sm font-medium">
              {t`Title`}
            </label>
            <Input
              id="map-details-title"
              value={title}
              autoFocus={titleError !== null}
              aria-invalid={titleError !== null || undefined}
              aria-describedby={titleError ? 'map-details-title-error' : undefined}
              onChange={(event) => onChange({ title: event.currentTarget.value })}
              className={cn(LINE, titleError && 'border-status-blocked-fg')}
            />
            {titleError ? (
              <p id="map-details-title-error" className="text-xs text-status-blocked-fg">
                {titleError}
              </p>
            ) : null}
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="map-details-description" className="text-sm font-medium">
              {t`Description`}
            </label>
            <Textarea
              id="map-details-description"
              rows={4}
              placeholder={t`What the map shows and where the data comes from.`}
              value={description}
              onChange={(event) => onChange({ description: event.currentTarget.value })}
              className={FIELD}
            />
          </div>
          <fieldset className="grid gap-0.5" disabled={visibilityBusy}>
            <legend className="mb-1 text-sm font-medium">{t`Who sees it`}</legend>
            {(['private', 'public'] as const).map((key) => (
              <label
                key={key}
                className={cn(
                  '-mx-2 flex items-start gap-3 rounded-md px-2 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                  visibilityBusy ? 'cursor-wait' : 'cursor-pointer hover:bg-muted/50',
                )}
              >
                <input
                  type="radio"
                  name="map-details-visibility"
                  value={key}
                  checked={visibility === key}
                  onChange={() => onVisibilityChange(key)}
                  className="mt-1 size-4 accent-primary dark:scheme-dark"
                />
                <span className="grid gap-0.5">
                  <VisibilityMark visibility={key} className="text-sm font-medium" />
                  <span className="text-xs text-muted-foreground">{visibilityMeaning(key)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {publicNote ? <p className="-mt-3 text-xs text-status-partial-fg">{publicNote}</p> : null}
          {publicUrl ? (
            <div className="grid gap-1.5">
              <label htmlFor="map-details-public-link" className="text-sm font-medium">
                {t`The public link`}
              </label>
              <div className="flex gap-2">
                <Input id="map-details-public-link" readOnly value={publicUrl} className={cn(LINE, 'bg-muted/50')} />
                <Button variant="outline" className={TOUCH} onClick={onCopyLink}>
                  {t`Copy`}
                </Button>
              </div>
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
