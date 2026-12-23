import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type RefObject } from 'react'
import { Combobox } from '@base-ui/react/combobox'
import type { BaseUIEvent } from '@base-ui/react/types'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Check, Loader2, Plus, Search, X } from 'lucide-react'

import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { searchGroupInstitutions } from '@/features/entity-groups/api/group-institution-search'
import { parsePastedCuis, type PastedCuis } from '@/features/entity-groups/lib/group-draft'
import {
  SEARCH_ACTIONS_CLASS,
  SEARCH_CLEAR_CLASS,
  SEARCH_FIELD_CLASS,
  SEARCH_FIELD_KEYBOARD_CLASS,
  SEARCH_ICON_CLASS,
  SEARCH_INPUT_CLASS,
  usePrefersReducedMotion,
} from '@/features/landing/components/search/search-field'
import { Message, resultRowClass, shortHint, Skeleton } from '@/features/landing/components/search/search-parts'
import { highlightSegments } from '@/features/landing/lib/search-highlight'
import { MIN_QUERY_CHARS } from '@/features/landing/lib/search-limits'
import { useKeyboardRoom } from '@/lib/hooks/use-keyboard-room'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { cn } from '@/lib/utils'
import type { EntitySearchNode } from '@/schemas/entities'
import { nodePlace, placeText } from './group-editor.new-members'

const LIMIT = 8
const PHONE = '(max-width: 767px) and (pointer: coarse)'

function Marked({ text, query, className }: { readonly text: string; readonly query: string; readonly className?: string }) {
  return (
    <span className={className}>
      {highlightSegments(text, query).map((segment, index) =>
        segment.match ? (
          <mark key={index} className="bg-primary/15 text-inherit underline decoration-primary/40 underline-offset-2">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  )
}

type InstitutionPickerProps = {
  readonly chosen: ReadonlySet<string>
  readonly inputRef: RefObject<HTMLInputElement | null>
  readonly onAdd: (entity: EntitySearchNode) => void
  readonly onRemove: (cui: string) => void
  readonly onPasteList: (list: PastedCuis) => void
  /** Inside a dialog the list is drawn in it, or a press on a row would count as a press outside. */
  readonly portalContainer?: HTMLElement | null
  /** Read at mount: the field takes the focus, without the keyboard's ring. */
  readonly autoFocus?: boolean
  readonly className?: string
}

/**
 * The landing's search, for choosing several: its field, list, row and messages (`search-field`, `search-parts`), on Base UI's
 * `Combobox` with `multiple`. A press adds the institution and the list stays open; a press on a chosen one takes it out.
 */
export function InstitutionPicker({ chosen, inputRef, onAdd, onRemove, onPasteList, portalContainer, autoFocus = false, className }: InstitutionPickerProps) {
  const [term, setTerm] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const pointerFocus = useRef(false)
  const highlighted = useRef<string | undefined>(undefined)
  const fieldRef = useRef<HTMLDivElement>(null)
  const { room } = useKeyboardRoom({ fieldRef, pinToTop: true })
  const reducedMotion = usePrefersReducedMotion()

  const [focusAtMount] = useState(autoFocus)
  useEffect(() => {
    if (!focusAtMount) return
    pointerFocus.current = true
    inputRef.current?.focus()
    pointerFocus.current = false
  }, [focusAtMount, inputRef])

  const trimmed = term.trim()
  const asked = useDebouncedValue(trimmed, 250)
  const read = useQuery({
    queryKey: ['development', 'group-editor', 'search', asked],
    queryFn: () => searchGroupInstitutions(asked, LIMIT),
    enabled: asked.length >= MIN_QUERY_CHARS,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 5 * 60_000,
  })
  const short = trimmed.length < MIN_QUERY_CHARS
  const current = !short && asked === trimmed && read.isSuccess && !read.isPlaceholderData
  const failed = !short && asked === trimmed && read.isError
  const results = short || failed ? [] : (read.data ?? [])
  const byCui = new Map(results.map((entity) => [entity.cui, entity]))
  const busy = !short && !current && !failed
  const open = isOpen && trimmed !== ''
  const count = chosen.size
  const inGroup = count === 0 ? t`Nicio instituție în grup` : plural(count, { one: '# instituție în grup', few: '# instituții în grup', other: '# de instituții în grup' })

  const press = (cui: string) => {
    const entity = byCui.get(cui)
    if (!entity || !current) return
    if (chosen.has(cui)) onRemove(cui)
    else onAdd(entity)
    // The next name typed takes this one's place; the list stays for one more from the same search.
    inputRef.current?.select()
  }

  const onKeyDown = (event: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return event.preventBaseUIHandler()
    // Up from the first row returns to the field and stays there, as on the landing.
    if (event.key === 'ArrowUp' && open && highlighted.current === undefined) return event.preventBaseUIHandler()
    if (event.key === 'Escape' && !open) {
      // Base UI's own Escape in a closed field empties the whole choice too.
      event.preventBaseUIHandler()
      return setTerm('')
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (!open) {
      // Base UI would highlight the first row as the list opens, and the next Enter would press it.
      event.preventBaseUIHandler()
      return setIsOpen(trimmed !== '')
    }
    if (highlighted.current !== undefined) return
    const first = results[0]
    if (current && first && !chosen.has(first.cui)) press(first.cui)
  }

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const list = parsePastedCuis(event.clipboardData.getData('text'))
    if (list === null) return
    event.preventDefault()
    onPasteList(list)
  }

  return (
    <Combobox.Root
      multiple
      items={results.map((entity) => entity.cui)}
      filter={null}
      // None while closed: opening, Base UI would highlight a chosen one by itself, and Enter would take it out.
      value={open ? [...chosen] : []}
      onValueChange={(next: string[]) => {
        if (!open) return
        const pressed = next.find((cui) => !chosen.has(cui)) ?? [...chosen].find((cui) => !next.includes(cui))
        if (pressed !== undefined) press(pressed)
      }}
      inputValue={term}
      onInputValueChange={(next, details) => {
        // The list closing, or a press on a row, leaves the text as it was typed.
        if (details.reason !== 'input-change' && details.reason !== 'clear-press') return
        setTerm(next)
        setIsOpen(true)
      }}
      open={open}
      onOpenChange={(next, details) => {
        // A press on a row keeps the list, for one more from the same search.
        if (!next && details.reason === 'item-press') return details.cancel()
        setIsOpen(next)
      }}
      itemToStringLabel={(cui: string) => byCui.get(cui)?.name ?? cui}
      onItemHighlighted={(cui) => {
        highlighted.current = cui
      }}
      openOnInputClick
      autoHighlight={false}
    >
      <div ref={fieldRef} className={cn('relative w-full scroll-mt-3', className)}>
        <Combobox.InputGroup
          onPointerDown={() => {
            pointerFocus.current = true
          }}
          onPointerUp={() => {
            pointerFocus.current = false
          }}
          onFocus={(event) => {
            if (event.target === inputRef.current) setKeyboardFocus(!pointerFocus.current)
            pointerFocus.current = false
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false)
          }}
          className={cn(SEARCH_FIELD_CLASS, 'pr-10', keyboardFocus && SEARCH_FIELD_KEYBOARD_CLASS)}
        >
          <Search aria-hidden="true" className={SEARCH_ICON_CLASS} />
          <Combobox.Input
            ref={inputRef}
            onFocus={() => {
              // On a phone the field goes to the top: the list then has the room down to the keyboard.
              if (window.matchMedia(PHONE).matches) fieldRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
            }}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            className={SEARCH_INPUT_CLASS}
            placeholder={t`Caută după nume sau CUI`}
            aria-label={t`Caută după nume sau CUI`}
            enterKeyHint="search"
            autoComplete="off"
          />
          <div className={SEARCH_ACTIONS_CLASS}>
            {busy && open ? <Loader2 aria-hidden="true" className="size-4 animate-spin text-muted-foreground" /> : null}
            {term === '' ? null : (
              <button
                type="button"
                aria-label={t`Șterge căutarea`}
                onClick={() => {
                  setTerm('')
                  inputRef.current?.focus()
                }}
                className={SEARCH_CLEAR_CLASS}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </Combobox.InputGroup>
      </div>

      <Combobox.Portal container={portalContainer ?? undefined}>
        <Combobox.Positioner align="start" className="z-30 outline-hidden">
          <Combobox.Popup
            aria-busy={busy || undefined}
            className={cn(
              'flex max-h-[min(var(--available-height),31rem)] w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-lg border border-foreground/55 bg-card shadow-lg',
              'data-[side=bottom]:rounded-t-none data-[side=bottom]:border-t-0 data-[side=top]:rounded-b-none data-[side=top]:border-b-0',
              'transition-opacity duration-150 data-starting-style:opacity-0',
            )}
            style={{ ...(reducedMotion ? { transition: 'none' } : {}), ...(room === null ? {} : { maxHeight: `min(${room}px, max(var(--available-height), 15rem))` }) }}
          >
            <div className="flex items-baseline justify-between gap-3 border-b bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              <span>{results.length > 0 ? t`Rezultate` : t`Caută`}</span>
              <span className="pr-7">CUI</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <Combobox.List className={cn('transition-opacity motion-reduce:transition-none', results.length > 0 && !current && 'pointer-events-none opacity-50')}>
                {(cui: string) => {
                  const entity = byCui.get(cui)
                  if (!entity) return null
                  const place = placeText(nodePlace(entity))
                  return (
                    <Combobox.Item key={cui} value={cui} className={cn(resultRowClass, 'pr-4')}>
                      <span className="min-w-0 flex-1">
                        <Marked
                          text={formatEntityDisplayName(entity.name, 'ro')}
                          query={trimmed}
                          className="line-clamp-2 text-sm font-medium text-card-foreground group-data-highlighted:text-primary"
                        />
                        {place ? <Marked text={place} query={trimmed} className="block truncate text-xs text-muted-foreground" /> : null}
                      </span>
                      <Marked text={cui} query={trimmed} className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground" />
                      {chosen.has(cui) ? (
                        <Check aria-hidden="true" strokeWidth={2.5} className="size-4 shrink-0 self-start text-primary mt-0.5 motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-150" />
                      ) : (
                        <Plus aria-hidden="true" className="size-4 shrink-0 self-start text-muted-foreground mt-0.5 group-data-highlighted:text-primary" />
                      )}
                    </Combobox.Item>
                  )
                }}
              </Combobox.List>
              {short ? (
                <Message>
                  {shortHint(MIN_QUERY_CHARS - trimmed.length)} <span className="text-muted-foreground/55">{t`Nume sau CUI.`}</span>
                </Message>
              ) : failed ? (
                <Message>
                  <span className="text-destructive">{t`Căutarea nu a răspuns.`}</span> <span className="text-muted-foreground/55">{t`Încearcă din nou într-un moment.`}</span>
                </Message>
              ) : results.length > 0 ? null : busy ? (
                <Skeleton />
              ) : (
                <Message>
                  <Trans>
                    Niciun rezultat pentru <strong className="font-medium text-foreground">{trimmed}</strong>. <span className="text-muted-foreground/55">Încearcă numele complet sau CUI-ul.</span>
                  </Trans>
                </Message>
              )}
            </div>
            {/* Where the list covers the group (one column), it says how many are in and gives the way back to them. */}
            <div className="flex items-center justify-between gap-3 border-t bg-muted/40 pl-4 pr-1 text-sm lg:hidden">
              <span className="text-muted-foreground tabular-nums">{inGroup}</span>
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  setIsOpen(false)
                  inputRef.current?.blur()
                }}
                className="inline-flex min-h-11 items-center px-3 font-semibold text-primary"
              >
                {t`Gata`}
              </button>
            </div>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}
