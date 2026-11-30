import { useState, type ReactNode } from 'react'
import { Eye, EyeOff, MoreVertical, Plus, Trash2 } from 'lucide-react'
import { Trans } from '@lingui/react/macro'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useDebouncedCallback } from '@/lib/hooks/useDebouncedCallback'
import { cn } from '@/lib/utils'

/** A section of the chart's controls: its name, how many items it holds, and its one action. */
export function SectionHead({
  title,
  count,
  children,
  className,
}: {
  readonly title: string
  readonly count?: number
  readonly children?: ReactNode
  readonly className?: string
}) {
  return (
    <div className={cn('flex min-h-9 flex-wrap items-center gap-x-2', className)}>
      <h2 className="text-sm font-semibold">
        {title}
        {count !== undefined ? <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">{count}</span> : null}
      </h2>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-x-1 gap-y-1">{children}</div>
    </div>
  )
}

export function AddButton({ label, onClick }: { readonly label: string; readonly onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-foreground" onClick={onClick} aria-label={label} title={label}>
      <Plus className="size-4" aria-hidden="true" />
    </Button>
  )
}

/**
 * Whether a row is drawn: an eye that is a switch to assistive technology, quieter than a coloured toggle repeated
 * on every row. Off, the eye is struck through and dimmed, as the row's name is.
 */
export function VisibilitySwitch({ checked, label, onCheckedChange }: { readonly checked: boolean; readonly label: string; readonly onCheckedChange: (checked: boolean) => void }) {
  return (
    <Button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      variant="ghost"
      size="icon"
      onClick={() => onCheckedChange(!checked)}
      className={cn('size-8 shrink-0 hover:text-foreground', checked ? 'text-foreground/70' : 'text-muted-foreground/60')}
    >
      {checked ? <Eye className="size-4" aria-hidden="true" /> : <EyeOff className="size-4" aria-hidden="true" />}
    </Button>
  )
}

/**
 * A colour square that opens the browser's picker. The square follows the pointer at once; the chart takes the
 * colour half a second after the last move, because every change to a chart rewrites the address and its history.
 */
export function ColourSwatch({ value, label, onCommit }: { readonly value: string; readonly label: string; readonly onCommit: (colour: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = useDebouncedCallback<[string]>((colour) => {
    onCommit(colour)
    setDraft(null)
  }, 500)
  const shown = draft ?? value
  return (
    <span
      className="relative block size-4 shrink-0 rounded-[4px] border border-foreground/15 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-1"
      style={{ backgroundColor: shown }}
    >
      <input
        type="color"
        value={shown}
        aria-label={label}
        title={label}
        onChange={(event) => {
          setDraft(event.target.value)
          commit(event.target.value)
        }}
        className="absolute -inset-1.5 size-[calc(100%+0.75rem)] cursor-pointer opacity-0"
      />
    </span>
  )
}

/** The „⋮” of a row: a named trigger and the row's actions. */
export function RowMenu({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground hover:text-foreground" aria-label={label} title={label}>
          <MoreVertical className="size-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Delete, asked twice inside the menu: the second step names what happens. */
export function DeleteMenuItem({ onDelete }: { readonly onDelete: () => void }) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="text-destructive">
        <Trash2 className="mr-2 size-4" aria-hidden="true" />
        <Trans>Delete</Trans>
      </DropdownMenuSubTrigger>
      <DropdownMenuPortal>
        <DropdownMenuSubContent className="mx-1 mt-0">
          <DropdownMenuItem className="text-destructive" onSelect={onDelete}>
            <Trans>Confirm Delete</Trans>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <Trans>Cancel</Trans>
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  )
}
