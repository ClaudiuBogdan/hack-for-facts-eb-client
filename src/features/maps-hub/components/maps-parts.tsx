import { forwardRef, useSyncExternalStore, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { AdvancedMapDatasetVisibility } from '@/features/advanced-map-datasets/api/schemas'
import { fullDate, whenParts, type WhenParts } from '../utils/maps-format'

/**
 * Small pieces shared by the hub and the item pages: the status marks (a coloured shape and a plain name, never a
 * tinted pill), the feature's dot loader, an icon button that always has a tooltip and a name, and dates.
 */

/** Menu items 44 px tall on a phone (a menu is the only way to a row's actions there), the shadcn 32 px from 768 px. */
export const MENU_TOUCH = 'max-md:[&_[role=menuitem]]:min-h-11 max-md:[&_[role=menuitemradio]]:min-h-11'

/** Dialog buttons: 44 px on a phone, 36 px from 640 px. */
export const TOUCH = 'h-11 sm:h-9'

/** The API's own type: a value the API adds fails the type check here, not at run time. */
export type Visibility = AdvancedMapDatasetVisibility

const SHAPE: Readonly<Record<Visibility, string>> = {
  // Private: a quiet filled disc. Unlisted: a ring (seen by those with the link). Public: the live disc.
  private: 'bg-muted-foreground/60',
  unlisted: 'border-[1.5px] border-status-live-fg bg-transparent',
  public: 'bg-status-live-fg',
}

function visibilityName(visibility: Visibility): string {
  switch (visibility) {
    case 'private':
      return t`Private`
    case 'unlisted':
      return t`Unlisted`
    case 'public':
      return t`Public`
  }
}

/** „● Privată”, „○ Nelistată”, „● Publică”: the colour is only in the shape; the name is foreground text (R13-I19). */
export function VisibilityMark({ visibility, className }: Readonly<{ visibility: Visibility; className?: string }>) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', SHAPE[visibility])} />
      {visibilityName(visibility)}
    </span>
  )
}

export type SaveState = 'draft-empty' | 'draft' | 'saved' | 'dirty' | 'saving' | 'failed'

function saveName(state: SaveState, short: boolean): string {
  switch (state) {
    case 'draft-empty':
      return t`Draft`
    case 'draft':
      return t`Unsaved`
    case 'saved':
      return t`Saved`
    case 'dirty':
      return short ? t`Unsaved` : t`Unsaved changes`
    case 'saving':
      return t`Saving…`
    case 'failed':
      return t`Not saved`
  }
}

const SAVE_SHAPE: Readonly<Record<SaveState, string>> = {
  'draft-empty': 'border-[1.5px] border-muted-foreground/60',
  draft: 'bg-status-partial-fg',
  saved: '',
  dirty: 'bg-status-partial-fg',
  saving: 'animate-pulse bg-muted-foreground/60',
  failed: 'bg-status-blocked-fg',
}

/** Where the work stands, said once, beside the title (R13-I4: the save button no longer repeats it). */
export function SaveMark({ state, short = false, className }: Readonly<{ state: SaveState; short?: boolean; className?: string }>) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      {state === 'saved' ? (
        // A check, not a second grey disc beside „● Privată”: the two marks must not look alike.
        <Check aria-hidden="true" className="size-3 shrink-0" />
      ) : (
        <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', SAVE_SHAPE[state])} />
      )}
      {saveName(state, short)}
    </span>
  )
}

/** The feature's loader: a label and three dots (DESIGN_PRINCIPLES §6), never a spinner (R13-M8). */
export function DotLoader({ label, className }: Readonly<{ label: string; className?: string }>) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground', className)} role="status">
      <span>{label}</span>
      <span className="flex items-center gap-2" aria-hidden="true">
        <span className="size-2 animate-pulse rounded-full bg-foreground/40" />
        <span className="size-2 animate-pulse rounded-full bg-foreground/40 [animation-delay:75ms]" />
        <span className="size-2 animate-pulse rounded-full bg-foreground/40 [animation-delay:150ms]" />
      </span>
    </div>
  )
}

/** An icon button: the tooltip says what it does, the same words are its accessible name; 44 px on touch. */
export const IconAction = forwardRef<
  HTMLButtonElement,
  Readonly<{ label: string; children: ReactNode; className?: string; tooltip?: string } & Omit<ComponentPropsWithoutRef<typeof Button>, 'children'>>
>(function IconAction({ label, children, className, tooltip, asChild, ...rest }, ref) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={ref}
          // A wrapped link keeps its own attributes: `type` on an anchor is a MIME type.
          type={asChild ? undefined : 'button'}
          asChild={asChild}
          variant="ghost"
          size="icon"
          aria-label={label}
          className={cn('size-11 shrink-0 text-muted-foreground hover:text-foreground md:size-9', className)}
          {...rest}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltip ?? label}</TooltipContent>
    </Tooltip>
  )
})

const MINUTE_MS = 60_000

/** One timer for every date on the page, while at least one is shown. */
const minuteListeners = new Set<() => void>()
let minuteTimer: ReturnType<typeof setInterval> | undefined

function subscribeToMinutes(listener: () => void): () => void {
  minuteListeners.add(listener)
  minuteTimer ??= setInterval(() => {
    for (const notify of minuteListeners) notify()
  }, MINUTE_MS / 2)
  return () => {
    minuteListeners.delete(listener)
    if (minuteListeners.size === 0 && minuteTimer !== undefined) {
      clearInterval(minuteTimer)
      minuteTimer = undefined
    }
  }
}

const readMinute = () => Math.floor(Date.now() / MINUTE_MS)

/** The server, and the browser while it hydrates, know no clock: a date then shows in full. */
const readNoMinute = () => null

function whenWords(parts: WhenParts): string {
  if (parts.kind === 'date') return parts.date
  const { time } = parts
  return parts.kind === 'today' ? t`today, ${time}` : t`yesterday, ${time}`
}

/** A date as a reader says it („azi, 14:32”, „5 dec.”), the full date in the `title` and the machine date in `dateTime`. */
export function When({ iso, className }: Readonly<{ iso: string; className?: string }>) {
  const { locale } = useLingui().i18n
  const minute = useSyncExternalStore(subscribeToMinutes, readMinute, readNoMinute)
  const full = fullDate({ iso, locale })
  return (
    <time dateTime={iso} title={full} className={cn('tabular-nums', className)}>
      {minute === null ? full : whenWords(whenParts({ iso, now: minute * MINUTE_MS, locale }))}
    </time>
  )
}

/** The middle dot between facts on a meta line. */
export function Dot() {
  return (
    <span aria-hidden="true" className="text-muted-foreground/60">
      ·
    </span>
  )
}
