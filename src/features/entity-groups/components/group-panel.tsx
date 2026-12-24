import { useId, useState, type ReactNode, type Ref } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Pencil, Plus, X } from 'lucide-react'

import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { rowName, type DraftRow } from '../hooks/use-draft-members'
import { MAX_GROUP_NAME_LENGTH } from '../lib/group-address'
import { automaticTitle } from '../lib/group-title'
import { placeText } from '../lib/institution-place'

const TEXT_BUTTON =
  'relative rounded-sm font-medium text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:decoration-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'

/** A group starts at two: until then the missing ones are drawn as places to fill. */
const LEAST = 2

type GroupPanelProps = {
  readonly rows: readonly DraftRow[]
  readonly name: string
  readonly onRename: (name: string) => void
  readonly onRemove: (row: DraftRow, index: number) => void
  readonly onClear: () => void
  /** Set after „Șterge tot", while the institutions can still be put back. */
  readonly onPutBack: (() => void) | null
  /** Set when names could not be read: asks for them again. */
  readonly onReadNames: (() => void) | null
  /** An empty place was pressed: the search takes the focus. */
  readonly onFill: () => void
  /** The panel moves no focus; its owner does, with these. The region takes it when the control that had it goes away. */
  readonly regionRef?: Ref<HTMLElement>
  /** Each row's ✕ in it has `data-remove`; its other buttons are the places to fill. */
  readonly listRef?: Ref<HTMLUListElement>
  readonly putBackRef?: Ref<HTMLButtonElement>
  readonly className?: string
  /** Where the list scrolls inside the panel, so that its foot stays in view. */
  readonly listClassName?: string
  /** Where the count is left to the owner, which says it elsewhere. */
  readonly countClassName?: string
  /** Below md the foot stands after the panel, in the owner's own box: these say where it goes there. */
  readonly footClassName?: string
  /** The foot: the buttons. */
  readonly children?: ReactNode
}

/** The group as the landing shows a list of institutions: a name, a caption with the CUI column, rows, and the action at the foot. */
export function GroupPanel({
  rows,
  name,
  onRename,
  onRemove,
  onClear,
  onPutBack,
  onReadNames,
  onFill,
  regionRef,
  listRef,
  putBackRef,
  className,
  listClassName,
  countClassName,
  footClassName,
  children,
}: GroupPanelProps) {
  const nameId = useId()
  /** The rows there at first come without motion; one added later slides in, so the eye finds it. */
  const [atFirst] = useState(() => new Set(rows.map((row) => row.cui)))
  const count = rows.length
  const names = rows.map(rowName)
  /** Whose the ✕ is: its name, with the code when another row has the same one. */
  const removedBy = (row: DraftRow) => {
    const name = rowName(row)
    const code = row.cui
    return names.indexOf(name) === names.lastIndexOf(name) ? name : t`${name} (CUI ${code})`
  }

  return (
    // From md the panel's box holds the region and the foot. Below md it is no box at all: the foot is then its owner's child, free to stay
    // at the bottom of the screen also while the region is still under it.
    <div
      className={cn(
        'max-md:contents md:flex md:flex-col md:overflow-hidden md:rounded-lg md:border md:border-input md:bg-card md:ring-ring md:has-[>section:focus-visible]:ring-2',
        className,
      )}
    >
      <section
        ref={regionRef}
        aria-label={t`Instituțiile din grup`}
        tabIndex={-1}
        className="flex flex-col focus:outline-hidden max-md:shrink-0 max-md:rounded-lg max-md:border max-md:border-input max-md:bg-card max-md:focus-visible:ring-2 max-md:focus-visible:ring-ring md:min-h-0 md:flex-1"
      >
        <div className="relative rounded-t-lg border-b focus-within:bg-muted/40 hover:bg-muted/40">
          <label htmlFor={nameId} className="sr-only">{t`Numele grupului (opțional)`}</label>
          <input
            id={nameId}
            value={name}
            maxLength={MAX_GROUP_NAME_LENGTH}
            autoComplete="off"
            placeholder={count < LEAST ? t`Numele grupului (opțional)` : automaticTitle(count)}
            onChange={(event) => onRename(event.target.value)}
            className="h-14 w-full truncate rounded-t-lg bg-transparent pl-4 pr-11 text-lg font-bold tracking-tight text-foreground outline-hidden placeholder:font-semibold placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          />
          <Pencil aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>

        <div className="flex min-h-10 items-center gap-3 border-b bg-muted/40 px-4 text-xs text-muted-foreground">
          {count > 0 ? (
            <>
              <span className={cn('tabular-nums', countClassName)}>{plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })}</span>
              {count > 1 ? (
                <button type="button" onClick={onClear} className={TEXT_BUTTON}>
                  {/* „Delete all" in English; the filters' „Șterge tot" is „Clear all". */}
                  {t({ message: 'Șterge tot', context: 'group editor' })}
                </button>
              ) : null}
              <span className="ml-auto pr-8">CUI</span>
            </>
          ) : onPutBack ? (
            <>
              <span>{t`Am șters tot.`}</span>
              <button ref={putBackRef} type="button" onClick={onPutBack} className={TEXT_BUTTON}>
                {t`Pune-le înapoi`}
              </button>
            </>
          ) : (
            <span>{t`Un grup are cel puțin două instituții.`}</span>
          )}
        </div>

        {onReadNames ? (
          <p role="status" className="border-b px-4 py-2 text-xs text-muted-foreground">
            {t`Numele nu s-au putut citi.`}{' '}
            <button type="button" onClick={onReadNames} className={TEXT_BUTTON}>
              {t`Încearcă din nou`}
            </button>
          </p>
        ) : null}

        <ul ref={listRef} className={cn('min-h-0 flex-1 overflow-x-clip overscroll-contain', listClassName)}>
          {rows.map((row, index) => {
            const place = row.place === null ? null : placeText(row.place)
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
                  {row.name !== null ? (
                    <span className="block break-words text-sm font-medium leading-5 text-card-foreground">{rowName(row)}</span>
                  ) : (
                    // As high as the name and with its baseline (the empty character), so the code beside it does not move as the name comes.
                    <span className="flex h-5 items-center text-sm leading-5 before:content-['\200b']">{row.reading ? <Skeleton className="h-3.5 w-2/3" /> : null}</span>
                  )}
                  {place === null ? null : <span className="block truncate text-xs text-muted-foreground">{place}</span>}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{row.cui}</span>
                <button
                  type="button"
                  data-remove
                  onClick={() => onRemove(row, index)}
                  aria-label={t`Scoate ${removedBy(row)}`}
                  className="relative -mr-1 inline-flex size-6 shrink-0 items-center justify-center self-start rounded-sm text-muted-foreground transition-colors after:absolute after:-inset-2.5 hover:bg-foreground/10 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            )
          })}
          {[t`Alege prima instituție`, t`Alege a doua instituție`].slice(count).map((label, index) => (
            <li key={label} className={cn('px-2 pb-2', index === 0 && 'pt-2')}>
              <button
                type="button"
                onClick={onFill}
                className="flex h-[3.125rem] w-full items-center justify-between rounded-md border border-dashed border-input px-[0.4375rem] text-left text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {label}
                <Plus aria-hidden="true" className="mr-0.5 size-4" />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {children ? <div className={cn('border-t md:bg-muted/40 md:p-3', footClassName)}>{children}</div> : null}
    </div>
  )
}
