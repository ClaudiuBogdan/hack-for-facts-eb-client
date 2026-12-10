import type { ReactNode } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, MoreVertical } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { IconAction, MENU_TOUCH } from '@/features/maps-hub/components/maps-parts'
import { cn } from '@/lib/utils'

/** Shown on hover or keyboard focus from 768 px, always below (touch has no hover). */
const ON_HOVER = 'md:opacity-0 md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100 data-[state=open]:opacity-100'

/**
 * A light row of the map editor's panel (R13, Task 12), for colour presets, group workspaces and filter rules: no card;
 * the drag handle, something leading (the round choice mark or a switch), the name and one detail line (they open
 * today's editor), something trailing, then the „⋮” menu. Read-only rows have no drag handle and no menu.
 */
export function PanelListRow({
  id,
  name,
  readOnly = false,
  active = false,
  leading,
  title,
  detail,
  onOpen,
  trailing,
  menu,
}: Readonly<{
  /** The row's id in its dnd-kit list. */
  id: string
  /** The row's name, for the drag handle's and the menu's labels. */
  name: string
  readOnly?: boolean
  /** The one in use: its name reads a little heavier. */
  active?: boolean
  leading: ReactNode
  title: ReactNode
  detail?: ReactNode
  onOpen?: () => void
  trailing?: ReactNode
  /** The menu's items. */
  menu?: ReactNode
}>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: readOnly })
  const text = (
    <>
      <span className={cn('block truncate text-sm', active && 'font-medium')}>{title}</span>
      {detail ? <span className="block truncate text-xs text-muted-foreground">{detail}</span> : null}
    </>
  )
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      className={cn(
        'group/row relative flex min-h-12 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/50 focus-within:bg-muted/50',
        isDragging && 'bg-background shadow-md',
      )}
    >
      {readOnly ? null : (
        <button
          type="button"
          aria-label={t`Move “${name}”`}
          className={cn(
            '-ml-1 inline-flex min-h-11 cursor-grab touch-none items-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing sm:min-h-0',
            ON_HOVER,
          )}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
      )}
      {leading}
      {onOpen && !readOnly ? (
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 rounded-sm text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {text}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{text}</div>
      )}
      {trailing}
      {readOnly || !menu ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconAction label={t`Actions for “${name}”`} tooltip={t`More actions`} className={cn('md:size-8', ON_HOVER)}>
              <MoreVertical className="size-4" aria-hidden="true" />
            </IconAction>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={MENU_TOUCH}>
            {menu}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </li>
  )
}

/** The round mark of the row in use; pressed, it is the one the map uses. */
export function ChoiceMark({ active, label, onChoose, disabled = false }: Readonly<{ active: boolean; label: string; onChoose: () => void; disabled?: boolean }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onChoose}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default sm:size-6"
    >
      <span aria-hidden="true" className={cn('flex size-4 items-center justify-center rounded-full border-[1.5px]', active ? 'border-primary' : 'border-muted-foreground/50')}>
        {active ? <span className="size-2 rounded-full bg-primary" /> : null}
      </span>
    </button>
  )
}
