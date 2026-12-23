import { useId, useRef, useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Pencil, Plus, X } from 'lucide-react'

import { Skeleton } from '@/components/ui/skeleton'
import { MAX_GROUP_NAME_LENGTH } from '@/features/entity-groups/lib/group-address'
import { automaticTitle } from '@/features/entity-groups/lib/group-title'
import { cn } from '@/lib/utils'
import { placeText, type PanelMembers, type PanelRow } from './group-editor.new-members'

const TEXT_BUTTON =
  'relative rounded-sm font-medium text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:decoration-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'

/** A group starts at two: until then the missing ones are drawn as places to fill. */
const LEAST = 2

type GroupPanelProps = {
  readonly members: PanelMembers
  readonly name: string
  readonly onRename: (name: string) => void
  readonly onRemove: (row: PanelRow) => void
  readonly onClear: () => void
  /** Set after „Golește", until an institution is in the group again. */
  readonly onPutBack: (() => void) | null
  /** An empty place was pressed: the search takes the focus. */
  readonly onFill: () => void
  /** The list scrolls inside the panel, so its foot stays in view. */
  readonly listClassName?: string
  readonly className?: string
  /** The foot: the buttons. */
  readonly children?: ReactNode
}

/** The group as the landing shows a list of institutions: a name, a caption with the CUI column, rows, and the action at the foot. */
export function GroupPanel({ members, name, onRename, onRemove, onClear, onPutBack, onFill, listClassName, className, children }: GroupPanelProps) {
  const { rows, retry } = members
  const nameId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  /** The rows there at first come without motion; one added later slides in, so the eye finds it. */
  const [atFirst] = useState(() => new Set(rows.map((row) => row.cui)))
  const missing = Math.max(0, LEAST - rows.length)

  const remove = (row: PanelRow, index: number) => {
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-remove]')
    const next = buttons?.[index + 1] ?? buttons?.[index - 1]
    if (next) next.focus({ preventScroll: true })
    else onFill()
    onRemove(row)
  }

  return (
    <section aria-label={t`Instituțiile din grup`} className={cn('flex min-h-0 flex-col overflow-hidden rounded-lg border border-input bg-card', className)}>
      <div className="group/name relative border-b focus-within:bg-muted/40 hover:bg-muted/40">
        <label htmlFor={nameId} className="sr-only">{t`Numele grupului (opțional)`}</label>
        <input
          id={nameId}
          value={name}
          maxLength={MAX_GROUP_NAME_LENGTH}
          autoComplete="off"
          placeholder={rows.length < LEAST ? t`Numele grupului (opțional)` : automaticTitle(rows.length)}
          onChange={(event) => onRename(event.target.value)}
          className="h-14 w-full truncate bg-transparent pl-4 pr-11 text-lg font-bold tracking-tight text-foreground outline-hidden placeholder:font-semibold placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        />
        <Pencil aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>

      <div className="flex min-h-10 items-center gap-3 border-b bg-muted/40 px-4 text-xs text-muted-foreground">
        {rows.length > 0 ? (
          <>
            <span className="tabular-nums">{plural(rows.length, { one: '# instituție', few: '# instituții', other: '# de instituții' })}</span>
            {rows.length > 1 ? (
              <button type="button" onClick={onClear} aria-label={t`Golește lista`} className={TEXT_BUTTON}>
                {t`Golește`}
              </button>
            ) : null}
            <span className="ml-auto pr-8">CUI</span>
          </>
        ) : onPutBack ? (
          <>
            <span>{t`Am golit lista.`}</span>
            <button type="button" onClick={onPutBack} className={TEXT_BUTTON}>
              {t`Pune-le înapoi`}
            </button>
          </>
        ) : (
          <span>{t`Un grup are cel puțin două instituții.`}</span>
        )}
      </div>

      {retry ? (
        <p role="status" className="border-b px-4 py-2 text-xs text-muted-foreground">
          {t`Numele nu s-au putut citi.`}{' '}
          <button type="button" onClick={retry} className={TEXT_BUTTON}>
            {t`Încearcă din nou`}
          </button>
        </p>
      ) : null}

      <ul ref={listRef} className={cn('min-h-0 flex-1 overscroll-contain', listClassName)}>
        {rows.map((row, index) => {
          const place = row.place ? placeText(row.place) : null
          return (
            <li
              key={row.cui}
              className={cn(
                'flex min-h-[3.625rem] items-baseline gap-3 py-2.5 pl-4 pr-4',
                index > 0 && 'border-t border-border/60',
                !atFirst.has(row.cui) && 'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-left-4 motion-safe:duration-300',
              )}
            >
              <span className="min-w-0 flex-1" aria-busy={row.reading}>
                {row.name === null ? (
                  row.reading ? <Skeleton className="my-1 h-3.5 w-2/3" /> : null
                ) : (
                  <span className="block break-words text-sm font-medium leading-5 text-card-foreground">{row.name}</span>
                )}
                {place ? <span className="block truncate text-xs text-muted-foreground">{place}</span> : null}
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{row.cui}</span>
              <button
                type="button"
                data-remove
                onClick={() => remove(row, index)}
                aria-label={t`Scoate ${row.name ?? row.cui}`}
                className="relative -mr-1 inline-flex size-6 shrink-0 items-center justify-center self-start rounded-sm text-muted-foreground transition-colors after:absolute after:-inset-2.5 hover:bg-foreground/10 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
        {Array.from({ length: missing }, (_, index) => (
          <li key={`missing-${index}`} className={cn('px-2 pb-2', index === 0 && 'pt-2')}>
            <button
              type="button"
              onClick={onFill}
              className="flex h-[3.125rem] w-full items-center justify-between rounded-md border border-dashed border-input px-[0.4375rem] text-left text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              {rows.length + index === 0 ? t`Alege prima instituție` : t`Alege a doua instituție`}
              <Plus aria-hidden="true" className="mr-0.5 size-4" />
            </button>
          </li>
        ))}
      </ul>

      {/* On a phone the buttons are in the bar at the bottom of the screen. */}
      {children ? <div className="border-t bg-muted/40 p-3 max-md:hidden">{children}</div> : null}
    </section>
  )
}
