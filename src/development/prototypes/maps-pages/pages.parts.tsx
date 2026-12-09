import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { VISIBILITY_NAMES, formatFull, formatWhen, type SeriesVisibility } from './pages.model'

/**
 * Small pieces shared by the hub and the item pages: the status marks (a coloured shape and a plain name, never a
 * tinted pill), the feature's dot loader, an icon button that always has a tooltip and a name, and dates.
 */

/** Menu items 44 px tall on a phone (a menu is the only way to a row's actions there), the shadcn 32 px from 768 px. */
export const MENU_TOUCH = 'max-md:[&_[role=menuitem]]:min-h-11 max-md:[&_[role=menuitemradio]]:min-h-11'

/** Dialog buttons: 44 px on a phone, 36 px from 640 px. */
export const TOUCH = 'h-11 sm:h-9'

const SHAPE: Readonly<Record<SeriesVisibility, string>> = {
  // Private: a quiet filled disc. Unlisted: a ring (seen by those with the link). Public: the live disc.
  private: 'bg-muted-foreground/60',
  unlisted: 'border-[1.5px] border-status-live-fg bg-transparent',
  public: 'bg-status-live-fg',
}

/** „● Privată”, „○ Nelistată”, „● Publică”: the colour is only in the shape; the name is foreground text (R13-I19). */
export function VisibilityMark({ visibility, className }: Readonly<{ visibility: SeriesVisibility; className?: string }>) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', SHAPE[visibility])} />
      {VISIBILITY_NAMES[visibility]}
    </span>
  )
}

export type SaveState = 'draft-empty' | 'draft' | 'saved' | 'dirty' | 'saving' | 'failed'

const SAVE_NAMES: Readonly<Record<SaveState, string>> = {
  'draft-empty': 'Ciornă',
  draft: 'Nesalvată',
  saved: 'Salvată',
  dirty: 'Modificări nesalvate',
  saving: 'Se salvează…',
  failed: 'Nu s-a salvat',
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
  const name = short && state === 'dirty' ? 'Nesalvată' : SAVE_NAMES[state]
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      {state === 'saved' ? (
        // A check, not a second grey disc beside „● Privată”: the two marks must not look alike.
        <Check aria-hidden="true" className="size-3 shrink-0" />
      ) : (
        <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', SAVE_SHAPE[state])} />
      )}
      {name}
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
>(function IconAction({ label, children, className, tooltip, ...rest }, ref) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={ref}
          type="button"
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

/** A date as a reader says it („azi, 14:32”, „5 dec.”), the full date in the `title` and the machine date in `dateTime`. */
export function When({ iso, className }: Readonly<{ iso: string; className?: string }>) {
  return (
    <time dateTime={iso} title={formatFull(iso)} className={cn('tabular-nums', className)}>
      {formatWhen(iso)}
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
