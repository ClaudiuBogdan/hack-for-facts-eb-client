import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode, RefObject } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Autocomplete } from '@base-ui/react/autocomplete'
import type { BaseUIEvent } from '@base-ui/react/types'
import { Loader2, Search, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useHotkeys } from 'react-hotkeys-hook'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import { useKeyboardRoom } from '@/lib/hooks/use-keyboard-room'
import type { EntitySearchHit } from '@/schemas/entity-search'
import type { SearchFilter } from '@/features/landing/lib/search-filters'
import {
  announcement,
  FilterChip,
  FilterSuggestionContent,
  Message,
  ResultRowContent,
  resultRowClass,
  ScopePill,
  secondTryText,
  shortHint,
  Skeleton,
  usePrefersReducedMotion,
} from '@/features/landing/components/search/search-parts'
import {
  SEARCH_ACTIONS_CLASS,
  SEARCH_CLEAR_CLASS,
  SEARCH_FIELD_CLASS,
  SEARCH_FIELD_KEYBOARD_CLASS,
  SEARCH_ICON_CLASS,
  SEARCH_INPUT_CLASS,
  ShortcutHint,
  takesFocusOnMount,
  type SearchHandover,
} from '@/features/landing/components/search/search-field'
import { isInViewport } from '@/features/landing/components/search/in-view-focus'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { resultLink, useEntitySelection, useSearchResults } from '@/features/landing/hooks/use-landing-search'
import { useClaimSearchShortcut } from '@/features/landing/hooks/use-search-shortcut'
import type { SearchStatus } from '@/features/landing/hooks/use-landing-search'

/**
 * The hero search and its results, on Base UI `Autocomplete`.
 *
 * Chosen over three alternatives that were built and measured side by side —
 * a hand-rolled combobox on Radix Popover, cmdk, and downshift — and the
 * reasoning is kept in `docs/design/landing-search-comparison.md` so it does
 * not have to be rediscovered. The short version:
 *
 * **`filter={null}` is a first-class server-driven mode**, not filtering
 * switched off. The list is `items`, in the order the API returned it.
 *
 * **Every change carries a `reason`** — `escape-key`, `item-press`,
 * `link-press`, `outside-press`, `focus-out`. Two-stage Escape becomes one
 * comparison instead of a fight with the layer, which is what it was on Radix,
 * where Escape fired from the document and flushed React state before the
 * input's own handler ran, collapsing both stages into one press.
 *
 * **Items take a `render` prop**, so an option genuinely *is* a TanStack
 * `Link` — the DOM has `<a role="option">`. That keeps `preload="intent"` and
 * keeps Cmd-click opening a new tab, which cmdk cannot do at all: it claims the
 * click for `onSelect` and a modified click navigates away in the current tab.
 *
 * **The popup reports the room it found**, as `--available-height` — consumed
 * on the popup itself below, because bounding only an inner scroller leaves the
 * popup at its natural height and hanging off the bottom of the window. Given
 * room it prefers to stay below and shrink; it flips when the room runs out,
 * and the panel follows rather than being held in place.
 *
 * **Filters are suggested, then worn as chips** — Gmail's labels. Type `firma
 * dedeman` and the list opens with a *Firme* row above the results; accept it
 * and `firma` leaves the text and becomes a chip in the field, the results
 * narrow to companies, and the query that goes out is `dedeman`. The vocabulary
 * and the narrowing live in `search-filters.ts`; what this file owns
 * is the two places a filter is drawn and the three ways it moves — accepted
 * from the list, removed from its own button, removed by Backspace on an empty
 * field. Suggestions are real options in their own group, so the arrow keys
 * reach them and Enter accepts them; a row of buttons above the list would have
 * needed a second keyboard model. Two Base UI defaults are opted out of for
 * them: an item press fills the input with the item's text, which
 * `onValueChange` ignores by reason, and closes the popup, which `onOpenChange`
 * ignores when the pressed item was a filter — the chip has just changed what
 * the list means, and the reader should see the list change.
 *
 * **The field is `Autocomplete.InputGroup`, not the input.** Chips sit inside
 * the border, so the border has to belong to something that contains both, and
 * the popup has to be as wide as that something. Base UI anchors the popup to
 * the group when there is one, and puts the open/side state attributes on it,
 * so the joined-panel styling below moved from the input to the group without
 * changing.
 *
 * Layout is the caller's — no `max-w-3xl mx-auto pt-8` baked in. That was what
 * forced the landing to reach into the shipped component with `[&_input]:`
 * descendant selectors, a hack that outranked the component's own classes and
 * broke silently when its internals moved.
 */

/**
 * The way on from this search to a fuller one, with the words typed (the legislation hub's advanced search; owner,
 * 27 November 2026). The caller's, copy and all: this component owns no words for it.
 */
export type SearchMore = {
  /** Where the words are searched further. */
  readonly link: (term: string) => { readonly to: string; readonly search: Record<string, unknown> }
  /** The way on's name: its group's label for assistive tech, and what Enter does when there is no answer. */
  readonly label: string
  /** The list's last row, under an answer and with none. */
  readonly row: (term: string) => ReactNode
  /** With no answer: the sentence said above the row (not part of the link). */
  readonly empty: (term: string) => ReactNode
}

/** The way on, as a row of the list: reached by the arrows and Enter like any other. */
type MoreItem = { readonly moreTerm: string }

/** What the list can hold: a filter to accept, an entity to open, or the way on. */
type ListItem = SearchFilter | EntitySearchHit | MoreItem
type ListGroup =
  | { readonly value: 'filters'; readonly items: readonly SearchFilter[] }
  | { readonly value: 'results'; readonly items: readonly EntitySearchHit[] }
  | { readonly value: 'laws'; readonly items: readonly EntitySearchHit[] }
  | { readonly value: 'more'; readonly items: readonly MoreItem[] }

function isFilterItem(item: ListItem | undefined): item is SearchFilter {
  return item !== undefined && 'triggers' in item
}

function isMoreItem(item: ListItem | undefined): item is MoreItem {
  return item !== undefined && 'moreTerm' in item
}

function SearchStatusView({ status, scope, rowsShown = false }: { readonly status: SearchStatus; readonly scope: string; readonly rowsShown?: boolean }) {
  switch (status.kind) {
    case 'scoped':
      return (
        <Message>
          <Trans>
            Scrie un nume pentru a căuta în{' '}
            <strong className="font-medium text-foreground">{scope}</strong>.
          </Trans>
        </Message>
      )

    case 'short':
      return (
        <Message>
          {shortHint(status.remaining)}{' '}
          <span className="text-muted-foreground/55">
            <Trans>Nume sau identificator.</Trans>
          </span>
        </Message>
      )

    case 'pending':
    case 'loading':
      return <Skeleton />

    case 'results':
      // The rows come from the always-mounted list below. A company part that
      // is not current says so under them: the rows stand, companies may lack.
      return status.partial && !status.stale ? (
        <p className="border-t px-4 py-2 text-xs text-muted-foreground">
          <Trans>Partea de firme a căutării nu este la zi acum: pot lipsi firme din listă.</Trans>
        </p>
      ) : null

    case 'incomplete':
      // Nothing shown is no answer here (shared-search contract r2 §3, r4).
      return status.reason === 'not-current' ? (
        <Message>
          <Trans>
            Nu putem spune că nu există rezultate pentru{' '}
            <strong className="font-medium text-foreground">{status.term}</strong>: partea de firme a
            căutării nu este la zi acum.{' '}
            <span className="text-muted-foreground/55">Încearcă din nou într-un moment.</span>
          </Trans>
        </Message>
      ) : (
        <Message>
          <Trans>
            Primele rezultate pentru{' '}
            <strong className="font-medium text-foreground">{status.term}</strong> nu pot fi afișate aici,
            dar căutarea are mai multe.{' '}
            <span className="text-muted-foreground/55">Încearcă numele complet sau identificatorul.</span>
          </Trans>
        </Message>
      )

    case 'empty':
      // With a way on, the empty answer is said by its row in the list (the sentence beside the button); with acts from
      // the laws' search, above them (`lawsFollow`).
      if (rowsShown) return null
      return (
        <Message>
          <Trans>
            Niciun rezultat pentru{' '}
            <strong className="font-medium text-foreground">{status.term}</strong>.{' '}
            <span className="text-muted-foreground/55">Încearcă numele complet sau identificatorul.</span>
          </Trans>
        </Message>
      )

    case 'invalid':
      return <Message><Trans>Verifică ghilimelele și cratimele din căutare.</Trans></Message>

    case 'error':
      return (
        <Message>
          <span className="text-destructive">
            <Trans>Căutarea nu a răspuns.</Trans>
          </span>{' '}
          <span className="text-muted-foreground/55">
            <Trans>Încearcă din nou într-un moment.</Trans>
          </span>
        </Message>
      )

    case 'idle':
    default:
      return null
  }
}

export function LandingSearch({
  className,
  inputRef: externalInputRef,
  placeholder: placeholderProp,
  autoFocus,
  autoFocusInView,
  scrollToTopOnFocus,
  onSelect,
  docTypes,
  entityTags,
  roles,
  isUat,
  uatsFirst,
  fixedScope,
  hrefOf,
  handover,
  more,
  portalContainer,
}: {
  readonly className?: string
  /**
   * The families the request asks for. Defaults to the landing's set; a page
   * about one kind of thing passes that kind alone and the server narrows.
   */
  readonly docTypes?: readonly string[]
  /** Source tags every row must carry, for a page whose population is a source (the NGO registry's `source::rnong`). */
  readonly entityTags?: readonly string[]
  /** Roles a row must play (any one of them), for a page whose population is a role: the public-enterprise hub's. */
  readonly roles?: readonly string[]
  /** Only the places (the UATs' city halls), for a page about places. */
  readonly isUat?: boolean
  /** The city hall first when the text names a UAT, as on the landing; on by default unless the scope is fixed (`useSearchResults`). */
  readonly uatsFirst?: boolean
  /**
   * A scope the reader cannot take off, worn as a pill before the text. With
   * it, category words no longer become chips — there is nothing left for a
   * chip to narrow to — and the messages name the scope. The label is the
   * caller's, already resolved, so this component owns no copy for it.
   */
  readonly fixedScope?: { readonly label: string; readonly Icon: LucideIcon }
  /**
   * Lets a caller move focus into the field.
   *
   * Optional and substituted for the internal one rather than merged with it,
   * because there is only ever one input and nothing here needs two handles on
   * it. Used by the hero, which has a control that removes itself and has to
   * put focus somewhere real afterwards.
   */
  readonly inputRef?: RefObject<HTMLInputElement | null>
  readonly placeholder?: string
  /** Focus on mount: `true` on a wide viewport, `'always'` on phones too (`takesFocusOnMount`). */
  readonly autoFocus?: boolean | 'always'
  /**
   * With `autoFocus`: take the focus at mount only where the field is already
   * wholly on screen, and without scrolling to it (`in-view-focus.ts`). The
   * landing's hero, whose field is below the fold on a short window. Read at
   * mount only, as `autoFocus` is.
   */
  readonly autoFocusInView?: boolean
  readonly scrollToTopOnFocus?: boolean
  readonly onSelect?: (entity: EntitySearchHit) => void
  /**
   * Where a result opens, when a page about one domain wants its own page for
   * it (the procurement front door opens an institution's procurement page,
   * not its profile). Null keeps the result's own link. Applied before the
   * row renders, so the link, Enter and Cmd-click all agree.
   */
  readonly hrefOf?: (entity: EntitySearchHit) => string | null
  /**
   * The plain field this one replaces (`DeferredLandingSearch`): its text
   * becomes the query, and its focus — caret, selection and whether the
   * keyboard brought it — is taken back at mount. Read at mount only.
   */
  readonly handover?: SearchHandover
  /** A way on to a fuller search, as the list's last row and, with no answer, beside the sentence. None without it. */
  readonly more?: SearchMore
  /**
   * Where the list is drawn, when not at the end of the page: inside a modal dialog (the site-wide search,
   * `GlobalSearchDialog`), whose focus trap, scroll lock and outside-press would otherwise treat the list as outside.
   */
  readonly portalContainer?: HTMLElement | null
}) {
  const { i18n } = useLingui()
  const placeholder = placeholderProp ?? t`Caută primării, firme, legi…`
  const {
    term, setTerm, filters, suggestions, addFilter, removeFilter, reset, status, laws, isCurrent, isRankingUats,
  } = useSearchResults({ docTypes, entityTags, roles, isUat, suggestions: fixedScope === undefined, uatsFirst: uatsFirst ?? fixedScope === undefined, initialTerm: handover?.term })
  const locale = useLinkLanguage()?.lang ?? 'ro'
  const commit = useEntitySelection({ onSelect, locale })
  const navigate = useNavigate()

  const [isOpen, setIsOpen] = useState(false)
  // Whether focus reached the input from the keyboard. The browser cannot say:
  // a text input matches `:focus-visible` however it was focused, so the
  // global `*:focus-visible` rule drew a blue outline on every click. The
  // pointer is remembered from `pointerdown` — which precedes the focus it
  // causes — and consumed by the focus event; a focus with no pointer before
  // it was Tab, ⌘K or a script. Autofocus on mount counts as not-keyboard.
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const pointerFocusRef = useRef(false)
  // The caller's wish at mount, and only then: callers pass `!useIsMobile()`,
  // which flips when a window is resized, and a resize is not a reason to take
  // focus from wherever the reader has put it.
  const autoFocusOnMountRef = useRef(autoFocus)
  const autoFocusInViewRef = useRef(autoFocusInView === true)
  // The plain field's state at mount, and only then: what it hands over is a moment, not a binding.
  const handoverOnMountRef = useRef(handover)
  // Set while the plain field's focus is being taken back, which is not the reader arriving at the field.
  const restoringFocusRef = useRef(false)
  // Which row the keyboard is on, if any. Kept in a ref rather than in state
  // because only the Enter handler reads it, and re-rendering the whole field
  // on every arrow key to store something nothing draws would be waste.
  const highlightedRef = useRef<ListItem | undefined>(undefined)
  const prefersReducedMotion = usePrefersReducedMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
  const localInputRef = useRef<HTMLInputElement>(null)
  const inputRef = externalInputRef ?? localInputRef
  // On a phone, the field back at the top once the keyboard is up: all the room above the keyboard is then the panel's.
  const { room } = useKeyboardRoom({ fieldRef: containerRef, pinToTop: scrollToTopOnFocus })

  useHotkeys('mod+k', (event) => {
    event.preventDefault()
    inputRef.current?.focus()
  })
  // The page's ⌘K is this field's: the dock's stands down while it is here.
  useClaimSearchShortcut()

  // Focus after mount, and only on a wide viewport. An `autoFocus` attribute
  // is server-rendered, where no viewport exists — callers pass
  // `!useIsMobile()`, which reads false on the server — so a phone got the
  // attribute and the browser could raise its keyboard over the page before
  // hydration corrected the value. The media query is the real viewport. The
  // focus is marked as not-keyboard for exactly this call, so a skipped one
  // leaves no flag behind to swallow the ring of the reader's first Tab.
  useEffect(() => {
    // After a plain field the mount is not the page's arrival: that field had the
    // autofocus, and whatever it did with it is restored below.
    if (handoverOnMountRef.current?.focus.current) return
    const input = inputRef.current
    // Only focus nobody has claimed: whatever the reader focused is theirs (`takesFocusOnMount`).
    if (!input || !takesFocusOnMount(autoFocusOnMountRef.current, input.ownerDocument)) return
    // The landing's own rule, on top of those: only a field already on screen, and the page stays where it is.
    const inViewOnly = autoFocusInViewRef.current
    if (inViewOnly && !isInViewport(input)) return
    pointerFocusRef.current = true
    input.focus({ preventScroll: inViewOnly })
    pointerFocusRef.current = false
    // A field that starts with a term (the landing's `/?q=`): the caret after it, ready to add to it.
    if (input.value) input.setSelectionRange(input.value.length, input.value.length)
  }, [inputRef])

  // The plain field's focus, taken back in the commit that replaced it, before
  // the next key can land anywhere else: the clear button if it had it, else
  // the input with its caret and selection, the ring only if the keyboard had
  // brought the focus there. No scroll — the field is where the reader left it.
  useLayoutEffect(() => {
    const taken = handoverOnMountRef.current?.focus.current
    const input = inputRef.current
    if (!taken?.focused || !input) return
    if (taken.focused === 'clear' && clearRef.current) {
      clearRef.current.focus({ preventScroll: true })
      return
    }
    restoringFocusRef.current = true
    pointerFocusRef.current = !taken.keyboard
    input.focus({ preventScroll: true })
    pointerFocusRef.current = false
    restoringFocusRef.current = false
    if (taken.selectionStart !== null && taken.selectionEnd !== null) {
      input.setSelectionRange(taken.selectionStart, taken.selectionEnd, taken.selectionDirection ?? undefined)
    }
  }, [inputRef])

  const isBusy = isRankingUats || status.kind === 'loading' || (status.kind === 'results' && status.stale)
  const isDropdownOpen = isOpen && status.kind !== 'idle'
  const pointed = (entity: EntitySearchHit): EntitySearchHit => {
    const href = hrefOf?.(entity)
    return href ? { ...entity, href, isExternal: false } : entity
  }
  const visibleResults = status.kind === 'results' ? status.results.map(pointed) : []
  // The acts of the laws' own search, under an answer of the field's own and with none: never while the field itself
  // is still asking or has failed.
  const lawRows = status.kind === 'results' || status.kind === 'empty' || status.kind === 'incomplete' ? laws : []
  const scope = [...(fixedScope ? [fixedScope.label] : []), ...filters.map((filter) => i18n._(filter.label))]
    .join(' · ')
  const hasContent = term.length > 0 || filters.length > 0

  // The groups, each present only when it has rows. Suggestions first: they
  // change what the rows below mean, so they are read before the rows are.
  // The laws' acts after the field's own rows, as a list of their own.
  // The way on, last: under an answer, or alone when there is none. Never before the search has run: not under the
  // „type more" hint (owner, 27 November 2026, over the round-1 review's case of a two-digit act number).
  const moreTerm = term.trim()
  const moreItem: MoreItem | null =
    more !== undefined && moreTerm !== '' && (status.kind === 'results' || status.kind === 'empty') ? { moreTerm } : null
  const moreAlone = moreItem !== null && status.kind === 'empty'
  const moreEmptyId = useId()
  const groups: readonly ListGroup[] = [
    ...(suggestions.length > 0 ? [{ value: 'filters', items: suggestions } as const] : []),
    ...(visibleResults.length > 0 ? [{ value: 'results', items: visibleResults } as const] : []),
    ...(lawRows.length > 0 ? [{ value: 'laws', items: lawRows } as const] : []),
    ...(moreItem !== null ? [{ value: 'more', items: [moreItem] } as const] : []),
  ]

  /**
   * Puts focus back in the input after a press elsewhere, remembering how the
   * press was made. A real click has `detail >= 1`; the `.click()` Base UI
   * dispatches for Enter on a highlighted option has `detail === 0`, and so
   * does a Space or Enter on a button. Without this, every mouse press on a
   * suggestion or a chip's remove button was read as keyboard focus and drew
   * the ring — measured 2026-09-10 in Chromium.
   */
  const refocusInput = (event: { readonly detail: number }) => {
    pointerFocusRef.current = event.detail > 0
    inputRef.current?.focus()
    // Focus events dispatch synchronously inside `focus()`, so the flag has
    // been consumed by now if focus moved — and must not linger if it did not.
    pointerFocusRef.current = false
  }

  const acceptFilter = (filter: SearchFilter, event: { readonly detail: number }) => {
    addFilter(filter)
    // The field keeps the reader's attention: a chip has appeared and the text
    // has changed, and both are in the field, not in the list.
    refocusInput(event)
  }

  return (
    <Autocomplete.Root
      // What the list may draw, which is not always what the query holds:
      // `keepPreviousData` keeps the previous term's rows around, and in the
      // `short` state those must not reappear under a two-character query.
      items={groups}
      // The list is the server's answer, in the server's order. Filtering it
      // again on the client would silently drop rows the API chose to return.
      filter={null}
      value={term}
      onValueChange={(next, details) => {
        // Pressing an option writes its text into the field, which is right
        // for an autocomplete and wrong here for both kinds of row: results
        // are anchors that navigate, and a filter becomes a chip, not text.
        if (details.reason === 'item-press') return
        setTerm(next)
        setIsOpen(true)
      }}
      open={isDropdownOpen}
      onOpenChange={(next, details) => {
        if (next) {
          setIsOpen(true)
          return
        }
        // Accepting a filter is not a reason to close. The list is about to
        // show what the chip kept, which is the whole point of accepting it.
        if (details.reason === 'item-press' && isFilterItem(highlightedRef.current)) return
        setIsOpen(false)
        // Escape in two stages, expressed as one comparison. The first press
        // arrives here with the list open and only closes it; the second
        // arrives with nothing open, so the input handler below clears.
        if (details.reason === 'escape-key' && !isDropdownOpen) reset()
      }}
      itemToStringValue={(item: ListItem) => (isFilterItem(item) ? i18n._(item.label) : isMoreItem(item) ? item.moreTerm : item.title)}
      onItemHighlighted={(item) => {
        highlightedRef.current = item
      }}
      openOnInputClick={false}
      // No row is preselected. Auto-highlighting the first result makes Enter
      // act on a guess, which is the same defect the hand-rolled version had to
      // gate against explicitly.
      autoHighlight={false}
    >
      <div ref={containerRef} className={cn('relative w-full scroll-mt-3', className)}>
        <Autocomplete.InputGroup
          aria-label={t`Căutare`}
          onPointerDown={() => { pointerFocusRef.current = true }}
          // Focus moves on pointerdown, so by pointerup the flag has either
          // been consumed or was for a press that moved nothing.
          onPointerUp={() => { pointerFocusRef.current = false }}
          onFocus={(event) => {
            if (event.target === inputRef.current) setKeyboardFocus(!pointerFocusRef.current)
            pointerFocusRef.current = false
          }}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false)
          }}
          // The field's look is `search-field`'s, which the plain field before this one draws too.
          className={cn(SEARCH_FIELD_CLASS, keyboardFocus && SEARCH_FIELD_KEYBOARD_CLASS)}
        >
          <Search aria-hidden="true" className={SEARCH_ICON_CLASS} />

          {fixedScope ? <ScopePill label={fixedScope.label} Icon={fixedScope.Icon} /> : null}

          {filters.map((filter) => (
            <FilterChip
              key={filter.id}
              filter={filter}
              onRemove={(removed, event) => {
                removeFilter(removed)
                refocusInput(event)
              }}
            />
          ))}

          <Autocomplete.Input
            ref={inputRef}
            onFocus={() => {
              if (scrollToTopOnFocus && !restoringFocusRef.current) {
                // The scroll is motion too, and DESIGN.md §Motion makes
                // reduced motion drop the flourish rather than shorten it.
                containerRef.current?.scrollIntoView({
                  behavior: prefersReducedMotion ? 'auto' : 'smooth',
                  block: 'start',
                })
              }
              setIsOpen(true)
            }}
            onKeyDown={(event: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) => {
              // Nothing below may act while an IME is composing. The Enter
              // that confirms a candidate — CJK, or a dead-key accent on
              // macOS Chrome — arrives here as a keydown, and without this
              // gate it took the first result and navigated away mid-word;
              // the Escape that cancels a composition would have emptied
              // the field. Base UI already ignores these for its own
              // handling; this handler has to as well. Both checks are
              // needed: Chrome reports `isComposing`, Safari reports the
              // real key with `isComposing` false and only keyCode 229
              // gives it away. Base UI's own handler is opted out as
              // well: it checks 229 for navigation and Enter, but its
              // "Escape on a closed field clears it" runs before that
              // check and would empty a half-composed word.
              if (event.nativeEvent.isComposing || event.keyCode === 229) {
                event.preventBaseUIHandler()
                return
              }

              // Backspace on an empty field takes the last chip off, which is
              // what a reader who has just watched a word turn into a chip
              // expects the key to do. Only on an empty field: with text in
              // it, Backspace is Backspace.
              if (event.key === 'Backspace' && term.length === 0 && filters.length > 0) {
                event.preventDefault()
                removeFilter(filters[filters.length - 1])
                return
              }

              // ArrowUp with the highlight already back in the field ends
              // the walk there.
              //
              // Base UI's Autocomplete exposes no `loop` control, and its
              // default sends the highlight round to the last row — so a
              // reader who presses Up once more than they needed, trying to
              // get back to what they typed, is thrown to the bottom of the
              // list instead. Down walks into the results, Up walks back
              // out, and the field is where the walk stops.
              //
              // `preventDefault()` does not do this. Base UI merges the
              // handler passed through `render` with its own and runs both
              // regardless; opting its handler out is a separate call, and
              // measuring was the only way to find that out — the guard ran
              // on every press and the highlight moved anyway.
              if (event.key === 'ArrowUp' && isDropdownOpen && !highlightedRef.current) {
                event.preventBaseUIHandler()
                return
              }

              // The second stage. Base UI has already closed the popup, so
              // by the time Escape reaches a closed input the reader is
              // asking for the field itself to be emptied — chips included.
              if (event.key === 'Escape' && !isDropdownOpen) {
                reset()
                return
              }
              if (event.key !== 'Enter') return

              // Enter on a closed field with something still in it reopens
              // the list, which is what makes the first Escape reversible.
              if (!isDropdownOpen) {
                if (!hasContent) return
                event.preventDefault()
                setIsOpen(true)
                return
              }

              // Enter on a highlighted filter is Base UI's to handle — it
              // presses the item and the press handler below puts the chip
              // on. Before the freshness gate, because a suggestion comes
              // from the text, not from the request, and is never stale.
              if (isFilterItem(highlightedRef.current)) return

              // Enter with a result highlighted is Base UI's to handle too —
              // the row is an anchor and the router navigates. Only the
              // *unhighlighted* case is ours.
              if (!isCurrent) {
                event.preventDefault()
                event.preventBaseUIHandler()
                return
              }
              if (highlightedRef.current) return
              if (isRankingUats) {
                event.preventDefault()
                event.preventBaseUIHandler()
                return
              }

              // Enter with nothing highlighted takes the first result, but
              // only once the list is known to answer what is in the box.
              // Without the gate, typing 'Cluj', pausing, adding ' N' and
              // pressing Enter opens the first result for 'Cluj'. Nothing
              // is auto-highlighted precisely so that this stays a decision
              // rather than a side effect of results arriving.
              if (!isCurrent) return
              // With no row of the field's own, the first act of the laws' search is the first row.
              const first = visibleResults[0] ?? lawRows[0]
              if (!first) {
                // No answer: Enter takes the words on to the fuller search, where there is one.
                if (more === undefined || moreItem === null) return
                event.preventDefault()
                const target = more.link(moreItem.moreTerm)
                void navigate({ to: target.to as '/', search: target.search as never })
                reset()
                setIsOpen(false)
                return
              }
              // The first row is the answer to what was typed (an exact CUI comes
              // first); one no page holds opens nothing, and the list stays open on it
              // rather than Enter passing over it to a row that only resembles it.
              if (first.href === '') {
                event.preventDefault()
                event.preventBaseUIHandler()
                return
              }
              event.preventDefault()
              commit(first)
              reset()
              setIsOpen(false)
            }}
            className={SEARCH_INPUT_CLASS}
            // A chip narrows the field to a family whose hint the caller never
            // wrote, so the field falls back to the generic one. A fixed scope
            // is the caller's, and so is the hint that fits it — „Nume sau
            // CUI" for companies, a subject or a matrix code for INS.
            placeholder={filters.length > 0 || (fixedScope && !placeholderProp) ? t`Nume sau identificator...` : placeholder}
            // The pill is a sibling the screen reader would not associate with
            // the input, so the scope is spoken as part of the field's name.
            aria-label={fixedScope ? `${fixedScope.label} · ${placeholder}` : placeholder}
            // Labels the phone keyboard's action key. Enter here takes the
            // first result once the list answers what is in the box, which is
            // what a reader who has typed into a search field expects that key
            // to do; without the hint iOS shows a plain "return".
            enterKeyHint="search"
          />

          <div className={SEARCH_ACTIONS_CLASS}>
            {isBusy ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin text-muted-foreground" />
            ) : null}
            {hasContent ? (
              <Autocomplete.Clear
                ref={clearRef}
                aria-label={t`Șterge căutarea`}
                // Base UI clears the text; the chips are ours to clear.
                onClick={reset}
                // Base UI keeps this out of the tab order. Defensible — Escape
                // twice also clears, so the function is reachable — but it is a
                // visible control, and a sighted keyboard user who can see a
                // button and cannot reach it has been told the interface is
                // lying. Escape stays the faster path; this is the discoverable
                // one.
                tabIndex={0}
                className={SEARCH_CLEAR_CLASS}
              >
                <X className="size-4" />
              </Autocomplete.Clear>
            ) : (
              <ShortcutHint />
            )}
          </div>
        </Autocomplete.InputGroup>

        <p aria-live="polite" className="sr-only">
          {isDropdownOpen ? announcement(status, suggestions.length, lawRows.length) : ''}
          {/* With no answer, Enter takes the words on: said, since no row is highlighted to say it (Codex review, round 1). */}
          {isDropdownOpen && moreAlone && more !== undefined ? ` ${t`Enter: ${more.label}.`}` : ''}
        </p>
      </div>

      <Autocomplete.Portal container={portalContainer ?? undefined}>
        <Autocomplete.Positioner align="start" className="z-30 outline-hidden">
          <Autocomplete.Popup
            aria-busy={isBusy || undefined}
            // Width from the anchor, height from the room the collision
            // calculation actually found — both measurements rather than the
            // guess `65vh` was. `--available-height` has to be consumed here on
            // the popup: bounding only the inner scroller leaves the popup at
            // its natural height, hanging off the bottom of the window. `flex`
            // so the header keeps its height and the list takes what is left.
            className={cn(
              'flex max-h-[var(--available-height)] w-[var(--anchor-width)] max-w-[var(--available-width)] flex-col overflow-hidden rounded-lg border bg-card',
              // The same neutral as the focused field, so the pair is one
              // continuous outline rather than two that happen to meet.
              'border-foreground/55 shadow-lg',
              // No border along the seam — the field has one there already, and
              // two stacked is a 2px rule where the design wants a single line.
              // Which edge that is comes off `data-side` rather than being
              // assumed: Base UI flips when the room below runs out, and a join
              // that assumes "below" inverts instead of moving. Pinning the
              // panel down to prevent that was tried and was worse — with the
              // field near the bottom edge it put the panel entirely off-screen,
              // zero rows reachable at three viewport heights.
              'data-[side=bottom]:rounded-t-none data-[side=bottom]:border-t-0',
              'data-[side=top]:rounded-b-none data-[side=top]:border-b-0',
              // Base UI animates with transitions rather than keyframes:
              // `data-starting-style` is the state the popup is in for one frame
              // before it opens, so a transition off it is the enter. A fade and
              // nothing else — a panel attached to the field that also rises
              // reads as sliding out from behind it, which undoes the join in
              // the one moment the reader is watching it happen.
              'transition-opacity duration-150 data-starting-style:opacity-0',
            )}
            // Reduced motion is honoured with an inline rule because it has to
            // outrank the class above, and a `motion-reduce:` utility beside it
            // is a coin flip on stylesheet order. On a phone with the field
            // focused, the header and three rows at least (the measured room
            // left a sliver of a panel on the owner's Android phone, 2 December
            // 2026), but never past the room above the keyboard.
            style={{
              ...(prefersReducedMotion ? { transition: 'none' } : {}),
              ...(room !== null ? { maxHeight: `min(${room}px, max(var(--available-height), 15rem))` } : {}),
            }}
          >
            {/* The only divider between the query and the answers, with the
                field standing directly on it. The left names the scope when
                there is one — the chips, read out — because the rows below are
                a different list once a chip is on. The right column holds each
                result's identifier, which is not necessarily a CUI. */}
            <div data-search-header className="flex items-baseline justify-between gap-3 border-b bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              <span>{scope || (status.kind === 'results' || lawRows.length > 0 ? t`Rezultate` : t`Caută`)}</span>
              <span>
                <Trans>Identificator</Trans>
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {status.kind === 'results' && status.secondTry ? (
                <p className={cn('border-b px-4 py-2 text-xs wrap-break-word text-muted-foreground', status.stale && 'opacity-50')}>{secondTryText(status.secondTry)}</p>
              ) : null}
              {/* Always mounted, even with nothing in it.
                  `aria-controls` on the field points at this list, so in the
                  four states that draw a message rather than rows — short,
                  pending, empty, error — rendering it conditionally left the
                  field announcing an open popup and naming an id that was not
                  in the document. That is the same defect the hand-rolled
                  version shipped, arriving here through the library's wiring
                  instead of through ours. */}
              {/* With no answer and a way on, the answer is a quiet sentence above the way on's row, never part of the link. */}
              {status.kind === 'empty' && status.lawsFollow ? (
                <Message>
                  <Trans>
                    Niciun rezultat pentru <strong className="font-medium text-foreground">{status.term}</strong> în afara legislației.
                  </Trans>
                </Message>
              ) : null}
              {moreAlone && more !== undefined ? <Message id={moreEmptyId}>{more.empty(status.kind === 'empty' ? status.term : moreTerm)}</Message> : null}
              <Autocomplete.List
                className={cn(
                  // The stale dim fades in. Measured under
                  // `prefers-reduced-motion: reduce`: the popup's inline rule
                  // above did not reach this element, and the list still
                  // reported a 150ms opacity transition. Same element, so
                  // the variant outranks the base utility and the cascade
                  // order concern in `usePrefersReducedMotion` does not apply.
                  'transition-opacity motion-reduce:transition-none',
                  status.kind === 'results' && status.stale && 'pointer-events-none opacity-50',
                )}
              >
                {(group: ListGroup) => (
                  <Autocomplete.Group key={group.value} items={group.items}>
                    {group.value === 'more' ? (
                      more === undefined ? null : (
                        <>
                          <Autocomplete.GroupLabel className="sr-only">{more.label}</Autocomplete.GroupLabel>
                          <Autocomplete.Collection>
                            {(item: MoreItem) => {
                              const target = more.link(item.moreTerm)
                              return (
                                <Autocomplete.Item
                                  key="more"
                                  value={item}
                                  // Out of date while the answer is (the rows above are too): it would carry words the list does not show.
                                  disabled={!isCurrent}
                                  data-search-more={moreAlone ? 'empty' : 'row'}
                                  // The answer above, said when the arrows reach the row: it names what this box searches (Codex review, round 2).
                                  aria-describedby={moreAlone ? moreEmptyId : undefined}
                                  className={cn(
                                    'flex cursor-pointer items-center gap-3 px-4 text-sm data-highlighted:bg-muted',
                                    'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                                    'border-t py-3',
                                  )}
                                  onClick={(event) => {
                                    if (!isCurrent) {
                                      event.preventDefault()
                                      return
                                    }
                                    // A new tab or window leaves this search as it is (Codex review, round 1).
                                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
                                    reset()
                                    setIsOpen(false)
                                  }}
                                  render={
                                    <Link
                                      to={target.to as '/'}
                                      search={target.search as never}
                                      preload={false}
                                      onClick={(event) => { if (!isCurrent) event.preventDefault() }}
                                    />
                                  }
                                >
                                  {/* The same row under an answer and with none: the whole row is the one link (owner, 27 November
                                      2026, over a button drawn inside it). With none, the answer is said above it, not in it. */}
                                  <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                                  <span className="min-w-0 flex-1">{more.row(item.moreTerm)}</span>
                                </Autocomplete.Item>
                              )
                            }}
                          </Autocomplete.Collection>
                        </>
                      )
                    ) : group.value === 'filters' ? (
                      <>
                        <Autocomplete.GroupLabel className="sr-only">
                          <Trans>Filtre sugerate</Trans>
                        </Autocomplete.GroupLabel>
                        <Autocomplete.Collection>
                          {(filter: SearchFilter) => (
                            <Autocomplete.Item
                              key={filter.id}
                              value={filter}
                              className={cn(resultRowClass, 'bg-muted/20')}
                              onClick={(event) => acceptFilter(filter, event)}
                            >
                              <FilterSuggestionContent filter={filter} />
                            </Autocomplete.Item>
                          )}
                        </Autocomplete.Collection>
                      </>
                    ) : (
                      <>
                        {group.value === 'laws' ? (
                          // Seen, unlike the other groups' names: it says that these rows are another search's answer.
                          <Autocomplete.GroupLabel className="border-t bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
                            <Trans>Legislație</Trans>
                          </Autocomplete.GroupLabel>
                        ) : (
                          <Autocomplete.GroupLabel className="sr-only">
                            <Trans>Rezultate</Trans>
                          </Autocomplete.GroupLabel>
                        )}
                        <Autocomplete.Collection>
                          {(entity: EntitySearchHit) => (
                            <Autocomplete.Item
                              key={entity.id}
                              value={entity}
                              className={resultRowClass}
                              // The anchor navigates, so the recorder is told to skip it.
                              // Cmd-click then works for free: the browser opens a tab,
                              // the router never runs, the selection is still counted.
                              disabled={!isCurrent || entity.href === ''}
                              onClick={(event) => {
                                if (!isCurrent || entity.href === '') {
                                  event.preventDefault()
                                  return
                                }
                                commit(entity, { skipNavigate: true })
                                reset()
                                setIsOpen(false)
                              }}
                              // `render` is what lets the option *be* the anchor rather
                              // than contain one, which is what keeps `preload="intent"`
                              // and Cmd-click working.
                              // A result no page holds stays a plain option: no anchor to follow.
                              render={
                                entity.href === '' ? (
                                  <div />
                                ) : (
                                  <Link
                                    {...resultLink(entity.href, locale)}
                                    preload={false}
                                    onClick={(event) => { if (!isCurrent) event.preventDefault() }}
                                  />
                                )
                              }
                            >
                              <ResultRowContent entity={entity} query={term.trim()} showDocType={!fixedScope && group.value !== 'laws'} />
                            </Autocomplete.Item>
                          )}
                        </Autocomplete.Collection>
                      </>
                    )}
                  </Autocomplete.Group>
                )}
              </Autocomplete.List>

              <SearchStatusView status={status} scope={scope} rowsShown={moreItem !== null || lawRows.length > 0} />
            </div>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
