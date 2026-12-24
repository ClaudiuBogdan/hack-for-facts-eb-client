import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type RefObject } from 'react'
import { Combobox } from '@base-ui/react/combobox'
import type { BaseUIEvent } from '@base-ui/react/types'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Check, Loader2, Plus, Search, X } from 'lucide-react'

import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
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
import { Analytics } from '@/lib/analytics'
import { useKeyboardRoom } from '@/lib/hooks/use-keyboard-room'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { holdsValidCnp } from '@/lib/privacy/cnp'
import { cn } from '@/lib/utils'
import type { EntitySearchNode } from '@/schemas/entities'
import { searchGroupInstitutions } from '../api/group-institution-search'
import { placeOfNode, placeText } from '../lib/institution-place'
import { withoutPersonalCodes } from '../lib/personal-codes'

const LIMIT = 8

/** Where the group stands beside the search, the list covers nothing of it and has no foot. */
const FOOT_HIDDEN = { md: 'md:hidden', lg: 'lg:hidden' } as const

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

function ResultRow({ entity, query, chosen }: { readonly entity: EntitySearchNode; readonly query: string; readonly chosen: boolean }) {
  const place = placeText(placeOfNode(entity))
  return (
    <Combobox.Item value={entity.cui} className={cn(resultRowClass, 'pr-4')}>
      <span className="min-w-0 flex-1">
        <Marked
          text={formatEntityDisplayName(entity.name, 'ro')}
          query={query}
          className="line-clamp-2 text-sm font-medium text-card-foreground group-data-highlighted:text-primary"
        />
        {place === null ? null : <Marked text={place} query={query} className="block truncate text-xs text-muted-foreground" />}
      </span>
      <Marked text={entity.cui} query={query} className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground" />
      {chosen ? (
        <Check
          aria-hidden="true"
          strokeWidth={2.5}
          className="mt-0.5 size-4 shrink-0 self-start text-primary motion-safe:animate-in motion-safe:zoom-in-50 motion-safe:duration-150"
        />
      ) : (
        <Plus aria-hidden="true" className="mt-0.5 size-4 shrink-0 self-start text-muted-foreground group-data-highlighted:text-primary" />
      )}
    </Combobox.Item>
  )
}

/**
 * The institutions that answer the text, and whether they are this text's or still the one's before it. A text with a personal code in it
 * is never asked for nor kept, not even as a query's key: it reads at once as one that finds nothing.
 */
function useInstitutionSearch(text: string) {
  const personal = holdsValidCnp(text)
  const settled = useDebouncedValue(personal ? '' : text, 250)
  const asked = personal ? '' : settled
  const { data, isSuccess, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: ['group-institutions', asked],
    queryFn: ({ signal }) => searchGroupInstitutions(asked, LIMIT, signal),
    enabled: asked.length >= MIN_QUERY_CHARS,
    placeholderData: keepPreviousData,
    // A search that failed is asked again by the reader alone.
    retry: false,
    refetchOnReconnect: false,
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
  })
  const found = isSuccess && !isPlaceholderData ? data.length : null
  useEffect(() => {
    if (found === null) return
    Analytics.capture(Analytics.EVENTS.EntitySearchPerformed, { query_len: asked.length, results_count: found, has_results: found > 0 })
  }, [asked, found])

  const short = text.length < MIN_QUERY_CHARS
  const current = personal || (!short && asked === text && found !== null)
  const failed = !short && asked === text && isError && !isFetching
  return {
    results: short || failed || personal ? [] : (data ?? []),
    short,
    current,
    failed,
    busy: !short && !current && !failed,
    /** Asks a failed search again; nothing for any other. */
    askAgain: () => {
      if (failed) void refetch()
    },
  }
}

type InstitutionPickerProps = {
  readonly chosen: ReadonlySet<string>
  readonly inputRef: RefObject<HTMLInputElement | null>
  /** False when it could not be added: the group is full. */
  readonly onAdd: (entity: EntitySearchNode) => boolean
  readonly onRemove: (entity: EntitySearchNode) => void
  /** True when the paste was a list and was taken over. */
  readonly onPasteText: (text: string) => boolean
  /** „Gata" was pressed: the list is closed and the field has left the focus to its owner. */
  readonly onDone: () => void
  /** Said over the results in place of „Rezultate": why nothing more can be added. */
  readonly caption?: string
  /** Inside a dialog the list is drawn in it, or a press on a row would count as a press outside. */
  readonly portalContainer?: HTMLElement | null
  /** Read at mount: the field takes the focus, without the keyboard's ring. */
  readonly autoFocus?: boolean
  /** For a phone: the list then has the room from the field down to the keyboard. */
  readonly scrollToTopOnFocus?: boolean
  /** From this width the group stands beside the search. Below it the list covers the group, and its foot says how many are in it. */
  readonly groupBesideFrom?: keyof typeof FOOT_HIDDEN
}

/**
 * The landing's search, for choosing several: its field, list, row and messages (`search-field`, `search-parts`), on Base UI's
 * `Combobox` with `multiple`. A press adds the institution and the list stays open; a press on a chosen one takes it out.
 */
export function InstitutionPicker({
  chosen,
  inputRef,
  onAdd,
  onRemove,
  onPasteText,
  onDone,
  caption,
  portalContainer,
  autoFocus = false,
  scrollToTopOnFocus = false,
  groupBesideFrom = 'lg',
}: InstitutionPickerProps) {
  const [term, setTerm] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  /** Set while a pointer may bring the focus: a text field cannot say itself what did. */
  const pointerFocus = useRef(false)
  const highlighted = useRef<string | undefined>(undefined)
  const fieldRef = useRef<HTMLDivElement>(null)
  const { room } = useKeyboardRoom({ fieldRef, pinToTop: scrollToTopOnFocus })
  const reducedMotion = usePrefersReducedMotion()

  const trimmed = term.trim()
  const { results, short, current, failed, busy, askAgain } = useInstitutionSearch(trimmed)
  const open = isOpen && trimmed !== ''
  const count = chosen.size
  const inGroup = count === 0 ? t`Nicio instituție în grup` : plural(count, { one: '# instituție în grup', few: '# instituții în grup', other: '# de instituții în grup' })

  const [focusAtMount] = useState(autoFocus)
  useEffect(() => {
    if (!focusAtMount) return
    pointerFocus.current = true
    inputRef.current?.focus()
    pointerFocus.current = false
  }, [focusAtMount, inputRef])

  /** Back to the field after a press elsewhere: the ring only if a key made the press (its click has no `detail`). */
  const focusField = ({ detail }: { readonly detail: number }) => {
    pointerFocus.current = detail > 0
    inputRef.current?.focus()
    pointerFocus.current = false
  }

  const press = (cui: string) => {
    const entity = results.find((result) => result.cui === cui)
    if (!entity || !current) return
    if (chosen.has(cui)) onRemove(entity)
    else if (onAdd(entity)) Analytics.capture(Analytics.EVENTS.EntitySearchSelected)
    // The next name typed takes this one's place; the list stays for one more from the same search.
    inputRef.current?.select()
  }

  const onKeyDown = (event: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) => {
    // A letter still being composed: its Enter and Escape are not the field's. Safari says it only by the key code.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return event.preventBaseUIHandler()
    // Now, not as the focus leaves: a window around the search takes the focus when a part of it goes while nothing has the focus.
    if (event.key === 'Tab') return setIsOpen(false)
    // Up from the first row returns to the field and stays there, as on the landing.
    if (event.key === 'ArrowUp' && open && highlighted.current === undefined) return event.preventBaseUIHandler()
    if (event.key === 'Escape' && !open) {
      // Base UI's own Escape in a closed field empties the whole choice too.
      event.preventBaseUIHandler()
      return setTerm('')
    }
    // A key held down is one press: a row would go in and out of the group until it is let go.
    if (event.key === 'Enter' && event.repeat) {
      event.preventDefault()
      return event.preventBaseUIHandler()
    }
    // Enter on a row is Base UI's: it presses the row.
    if (event.key !== 'Enter' || (open && highlighted.current !== undefined)) return
    event.preventDefault()
    // With no row chosen Base UI would close the list.
    event.preventBaseUIHandler()
    askAgain()
    if (!open) return setIsOpen(trimmed !== '')
    const first = results[0]
    if (first && !chosen.has(first.cui)) press(first.cui)
  }

  /** From the field's ✕ or the foot of the list, Escape goes the same way as from the field, which takes the focus. */
  const onKeyDownBeside = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || event.target === inputRef.current) return
    if (open) setIsOpen(false)
    else setTerm('')
    focusField({ detail: 0 })
  }

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (!onPasteText(event.clipboardData.getData('text'))) return
    event.preventDefault()
    // What became of the list is said under the field, where the results of the text before it would cover it.
    setIsOpen(false)
    setTerm('')
  }

  return (
    <Combobox.Root
      multiple
      items={results.map((entity) => entity.cui)}
      filter={null}
      // None while closed: opening, Base UI would highlight a chosen one by itself, and Enter would take it out.
      value={open ? [...chosen] : []}
      onValueChange={(next: string[], { reason, event }) => {
        // Only a press on a row of the open list changes the group, by that row alone. A double click is one press.
        if (!open || reason !== 'item-press' || event.detail > 1) return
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
      onItemHighlighted={(cui) => {
        highlighted.current = cui
      }}
      openOnInputClick
      autoHighlight={false}
    >
      {/* Marked, so that a window around it can tell an Escape that is the search's from one that closes the window. */}
      <div ref={fieldRef} data-institution-search="" onKeyDown={onKeyDownBeside} className="relative w-full scroll-mt-3">
        <Combobox.InputGroup
          onPointerDown={() => {
            pointerFocus.current = true
          }}
          // Not at pointerup: a finger is lifted before the field gets the focus.
          onClick={() => {
            pointerFocus.current = false
          }}
          onPointerCancel={() => {
            pointerFocus.current = false
          }}
          onFocus={(event) => {
            if (event.target === inputRef.current) setKeyboardFocus(!pointerFocus.current)
            pointerFocus.current = false
          }}
          onBlur={(event) => {
            if (event.currentTarget.contains(event.relatedTarget)) return
            setKeyboardFocus(false)
            // A press that ended outside the field had no click to clear it.
            pointerFocus.current = false
          }}
          className={cn(SEARCH_FIELD_CLASS, 'pr-10', keyboardFocus && SEARCH_FIELD_KEYBOARD_CLASS)}
        >
          <Search aria-hidden="true" className={SEARCH_ICON_CLASS} />
          <Combobox.Input
            ref={inputRef}
            onFocus={() => {
              if (scrollToTopOnFocus) fieldRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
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
                // The field keeps the focus: on a phone, one coming back would scroll the page.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  setTerm('')
                  focusField(event)
                }}
                className={SEARCH_CLEAR_CLASS}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </Combobox.InputGroup>
        {/* The answer alone: what a press did to the group is the editor's to say. */}
        <p aria-live="polite" className="sr-only">
          {!open || short
            ? null
            : failed
              ? t`Căutarea nu a răspuns.`
              : busy
                ? t`Se caută.`
                : results.length === 0
                  ? t`Niciun rezultat.`
                  : plural(results.length, { one: '# rezultat.', few: '# rezultate.', other: '# de rezultate.' })}
        </p>
      </div>

      <Combobox.Portal container={portalContainer ?? undefined}>
        {/* Below md over the site's bottom bar (z-40), which would cover „Gata"; from md under its side menu (z-40), or a press on a link there would add a row. */}
        <Combobox.Positioner align="start" className="max-md:z-45 md:z-30 outline-hidden">
          <Combobox.Popup
            aria-busy={busy || undefined}
            onKeyDown={onKeyDownBeside}
            className={cn(
              'flex max-h-[min(var(--available-height),31rem)] w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-lg border border-foreground/55 bg-card shadow-lg',
              'data-[side=bottom]:rounded-t-none data-[side=bottom]:border-t-0 data-[side=top]:rounded-b-none data-[side=top]:border-b-0',
              'transition-opacity duration-150 data-starting-style:opacity-0',
            )}
            style={{ ...(reducedMotion ? { transition: 'none' } : {}), ...(room === null ? {} : { maxHeight: `min(${room}px, max(var(--available-height), 15rem))` }) }}
          >
            <div className="flex items-baseline justify-between gap-3 border-b bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              <span>{results.length > 0 ? (caption ?? t`Rezultate`) : t`Caută`}</span>
              <span className="pr-7">CUI</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <Combobox.List className={cn('transition-opacity motion-reduce:transition-none', results.length > 0 && !current && 'pointer-events-none opacity-50')}>
                {results.map((entity) => (
                  <ResultRow key={entity.cui} entity={entity} query={trimmed} chosen={chosen.has(entity.cui)} />
                ))}
              </Combobox.List>
              {short ? (
                <Message>
                  {shortHint(MIN_QUERY_CHARS - trimmed.length)} <span className="text-muted-foreground">{t`Nume sau CUI.`}</span>
                </Message>
              ) : failed ? (
                <Message>
                  <span className="text-foreground">{t`Căutarea nu a răspuns.`}</span>{' '}
                  <button
                    type="button"
                    tabIndex={-1}
                    // The field keeps the focus: the button goes as it is pressed.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={(event) => {
                      askAgain()
                      focusField(event)
                    }}
                    className="relative rounded-sm font-medium text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors after:absolute after:-inset-x-2 after:-inset-y-3.5 hover:decoration-foreground"
                  >
                    {t`Încearcă din nou`}
                  </button>
                </Message>
              ) : results.length > 0 ? null : busy ? (
                <Skeleton />
              ) : (
                <Message>
                  <Trans>
                    Niciun rezultat pentru <strong className="font-medium text-foreground">{withoutPersonalCodes(trimmed)}</strong>.{' '}
                    <span className="text-muted-foreground">Încearcă numele complet sau CUI-ul.</span>
                  </Trans>
                </Message>
              )}
            </div>
            <div className={cn('flex items-center justify-between gap-3 border-t bg-muted/40 pl-4 pr-1 text-sm', FOOT_HIDDEN[groupBesideFrom])}>
              <span className="text-muted-foreground tabular-nums">{inGroup}</span>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setIsOpen(false)
                  inputRef.current?.blur()
                  onDone()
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
