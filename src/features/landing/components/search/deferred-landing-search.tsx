import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ComponentProps, RefObject } from 'react'
import { Search, X } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { MIN_QUERY_CHARS } from '@/features/landing/lib/search-limits'
import { quietImport, reloadForFreshCode } from '@/lib/chunk-recovery'
import { cn } from '@/lib/utils'
import { useKeyboardRoom } from '@/lib/hooks/use-keyboard-room'
import { useClaimSearchShortcut } from '@/features/landing/hooks/use-search-shortcut'
import type { LandingSearch } from './landing-search'
import {
  isSearchShortcut,
  ScopePill,
  SEARCH_ACTIONS_CLASS,
  SEARCH_CLEAR_CLASS,
  SEARCH_FIELD_CLASS,
  SEARCH_FIELD_KEYBOARD_CLASS,
  SEARCH_ICON_CLASS,
  SEARCH_INPUT_CLASS,
  ShortcutHint,
  takesFocusOnMount,
  usePrefersReducedMotion,
  type SearchFocus,
} from './search-field'
import { isInViewport } from './in-view-focus'

/**
 * The site search as a page first gets it: a plain field, server-rendered in
 * the combobox's own box, that fetches the combobox (`LandingSearch`, ≈45 KB
 * of Base UI and floating-ui) when the reader comes to it — focus, a pointer
 * over it, ⌘K — or when the page is idle, and then hands over to it. Nobody
 * can use the combobox before the page has hydrated, so its code is no part of
 * what the page waits for.
 *
 * The hand-over loses nothing. What was typed — before hydration too, into the
 * server's field — becomes the combobox's query;
 * a focused field stays focused — the input with its caret and selection, or
 * the clear button — with the keyboard ring only if the keyboard brought the
 * focus. A composition in progress (an IME, a dead key) is finished in the
 * plain field first. The plain field is the combobox at rest to a screen
 * reader too: the same role, name and states.
 *
 * A combobox that cannot load (an old tab asking for code a deploy removed)
 * is never a reload of the page being read: the field says so once the reader
 * uses it, and its „try again" asks for a fresh page, as the app's other
 * deferred parts do.
 *
 * Once fetched, the combobox is drawn at once wherever the field mounts again
 * (a later page of the visit); only hydration draws the plain field first,
 * since the server cannot draw anything else.
 *
 * A field can start with a term (`initialTerm`: the landing's `/?q=`). The
 * server draws it, the plain field hands it over like typed text, and a
 * queryable one fetches the combobox at once rather than at idle, so its
 * answer is ready when the reader comes to it.
 */

type Combobox = typeof LandingSearch
export type DeferredLandingSearchProps = Omit<ComponentProps<Combobox>, 'handover'> & {
  /** The text the field starts with. Read at mount: a caller with a new term mounts a new field (`key`). */
  readonly initialTerm?: string
}

/** How long the field waits for an idle moment before it fetches the combobox anyway. */
const IDLE_TIMEOUT_MS = 3000
/** Where the browser has no idle callback (Safari): the wait before fetching. */
const NO_IDLE_DELAY_MS = 1000

let loadedCombobox: Combobox | null = null
let pendingLoad: Promise<void> | null = null
let loadFailed = false
const listeners = new Set<() => void>()
const notify = () => {
  for (const listener of listeners) listener()
}

/**
 * Fetches the combobox once per document. Loaded for the reader, not by them:
 * a failed chunk leaves the plain field and never reloads the page, and is not
 * asked for again by itself — the browser keeps the failure (`retryCombobox`).
 */
function loadCombobox() {
  if (loadedCombobox || pendingLoad || loadFailed) return
  pendingLoad = quietImport(() => import('./landing-search'))
    .then((module) => {
      loadedCombobox = module.LandingSearch
    })
    .catch(() => {
      loadFailed = true
    })
    .finally(() => {
      pendingLoad = null
      notify()
    })
}

/**
 * The landing's route asks for the combobox as its code arrives (`routes/index.lazy.tsx`), before the field has
 * hydrated: the same one load, as quiet, failing the same way.
 */
// eslint-disable-next-line react-refresh/only-export-components -- the load's one-time state lives in this module
export function preloadCombobox() {
  loadCombobox()
}

/** The reader's „try again": a fresh page, which can load the code; offline, the fetch once more in place. */
function retryCombobox() {
  if (reloadForFreshCode()) return
  loadFailed = false
  notify()
  loadCombobox()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const currentCombobox = () => loadedCombobox
const noCombobox = () => null
const noSubscription = () => () => undefined
const onClient = () => true
const onServer = () => false
const currentFailure = () => loadFailed
const noFailure = () => false

/** Where ⌘K is the page's to take: not while typing in another field (`useHotkeys`' rule too). */
function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

export function DeferredLandingSearch({ initialTerm, ...props }: DeferredLandingSearchProps) {
  // The server's answer, and so hydration's, is always the plain field.
  const Combobox = useSyncExternalStore(subscribe, currentCombobox, noCombobox)
  // A field the page hydrates takes the combobox only in a task after hydration's. A press that lands while the page
  // hydrates hydrates the field inside its pointerdown, effects and all; a combobox already loaded (the landing asks
  // for it with its code) would then replace the node the browser's mousedown goes on to focus, and the focus would
  // fall to the page. A field mounted on the client draws a loaded combobox at once.
  const mountedOnClient = useSyncExternalStore(noSubscription, onClient, onServer)
  const [settled, setSettled] = useState(mountedOnClient)
  useEffect(() => {
    if (settled) return
    const id = window.setTimeout(() => setSettled(true), 0)
    return () => window.clearTimeout(id)
  }, [settled])
  const [term, setTerm] = useState(initialTerm ?? '')
  const [composing, setComposing] = useState(false)
  const focusRef = useRef<SearchFocus | null>(null)
  if (Combobox && settled && !composing) return <Combobox {...props} handover={{ term, focus: focusRef }} />
  return <PlainSearchField {...props} term={term} onTermChange={setTerm} onComposingChange={setComposing} focusRef={focusRef} />
}

function PlainSearchField({
  className,
  inputRef: externalInputRef,
  placeholder: placeholderProp,
  autoFocus,
  autoFocusInView,
  scrollToTopOnFocus,
  fixedScope,
  term,
  onTermChange,
  onComposingChange,
  focusRef,
}: Omit<DeferredLandingSearchProps, 'initialTerm'> & {
  readonly term: string
  readonly onTermChange: (term: string) => void
  readonly onComposingChange: (composing: boolean) => void
  /** Written as the field unmounts: where its focus was, for the combobox to take back. */
  readonly focusRef: RefObject<SearchFocus | null>
}) {
  const placeholder = placeholderProp ?? t`Caută primării, firme, legi…`
  // As the combobox draws it: the ring for keyboard focus only, the pointer remembered from `pointerdown`.
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  const keyboardFocusRef = useRef(false)
  const pointerFocusRef = useRef(false)
  const autoFocusOnMountRef = useRef(autoFocus)
  const autoFocusInViewRef = useRef(autoFocusInView === true)
  // The text the field was drawn with — empty, or the caller's term — against which the input tells what the reader changed.
  const mountTermRef = useRef(term)
  const prefersReducedMotion = usePrefersReducedMotion()
  const failed = useSyncExternalStore(subscribe, currentFailure, noFailure)
  const containerRef = useRef<HTMLDivElement>(null)
  const localInputRef = useRef<HTMLInputElement>(null)
  const inputRef = externalInputRef ?? localInputRef
  // The first tap usually lands here: the field back at the top once the phone's keyboard is up, as the combobox does.
  useKeyboardRoom({ fieldRef: containerRef, pinToTop: scrollToTopOnFocus })

  const markFocus = (keyboard: boolean) => {
    keyboardFocusRef.current = keyboard
    setKeyboardFocus(keyboard)
  }

  // What the reader did to the server's field before the page hydrated — typed, replaced the term, deleted it all.
  // Hydration leaves it in the input but not in the state, and the next render would write the drawn text over it;
  // taken into the state now, it stays, with its caret, and reaches the combobox. A field mounted on the client
  // holds the state already.
  // A composition in progress there (an IME's word) sent no `compositionstart` this field saw; the landing's head did
  // (`search-shortcut-script.ts`). The combobox waits for its end, or for the focus to leave, as for one seen here.
  useLayoutEffect(() => {
    const input = inputRef.current
    const typed = input?.value
    if (typed !== undefined && typed !== mountTermRef.current) onTermChange(typed)
    if (input && window.__searchComposing && input.ownerDocument.activeElement === input) onComposingChange(true)
  }, [inputRef, onTermChange, onComposingChange])

  // Idle: the combobox comes in behind the page, ready before most readers reach the field. A field that starts
  // with a queryable term asks for it at once: its answer is what the reader came for.
  useEffect(() => {
    if (mountTermRef.current.trim().length >= MIN_QUERY_CHARS) {
      loadCombobox()
      return
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(loadCombobox, { timeout: IDLE_TIMEOUT_MS })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(loadCombobox, NO_IDLE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [])

  // Focus after mount on a wide viewport, as the combobox does (see there); not-keyboard focus. Only focus nobody has
  // claimed: a reader who reached the field, its clear button or anything else before the page hydrated keeps it.
  // On a term they have not touched, the caret goes after it, ready to add to it.
  // With `autoFocusInView` (the landing), only a field already wholly on screen, and without scrolling to it. A field
  // left unfocused here hands over no focus, so the combobox that replaces it takes none either.
  useEffect(() => {
    const input = inputRef.current
    if (!input || !takesFocusOnMount(autoFocusOnMountRef.current, input.ownerDocument)) return
    const inViewOnly = autoFocusInViewRef.current
    if (inViewOnly && !isInViewport(input)) return
    pointerFocusRef.current = true
    input.focus({ preventScroll: inViewOnly })
    pointerFocusRef.current = false
    if (input.value && input.value === mountTermRef.current) input.setSelectionRange(input.value.length, input.value.length)
  }, [inputRef])

  // The page's ⌘K is this field's, as the combobox's is (`useClaimSearchShortcut`).
  useClaimSearchShortcut()

  // ⌘K / Ctrl+K, as the combobox binds `mod+k`: Cmd on Apple platforms, Ctrl elsewhere, nothing else held.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isSearchShortcut(event) || isTypingTarget(event.target)) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [inputRef])

  // As the combobox replaces this field: where the focus was, in the same commit, before the node goes.
  useLayoutEffect(() => {
    const input = inputRef.current
    // The field's group: besides the input, its one focusable control is the clear button.
    const group = input?.closest('[role="group"]')
    return () => {
      if (!input) return
      const active = input.ownerDocument.activeElement
      focusRef.current = {
        focused: active === input ? 'input' : active instanceof HTMLButtonElement && group?.contains(active) ? 'clear' : null,
        keyboard: keyboardFocusRef.current,
        selectionStart: input.selectionStart,
        selectionEnd: input.selectionEnd,
        selectionDirection: input.selectionDirection,
      }
    }
  }, [inputRef, focusRef])

  return (
    <div ref={containerRef} className={cn('relative w-full scroll-mt-3', className)}>
      <div
        role="group"
        aria-label={t`Căutare`}
        onPointerEnter={loadCombobox}
        onPointerDown={() => {
          pointerFocusRef.current = true
        }}
        onPointerUp={() => {
          pointerFocusRef.current = false
        }}
        onFocus={(event) => {
          if (event.target === inputRef.current) markFocus(!pointerFocusRef.current)
          pointerFocusRef.current = false
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) markFocus(false)
        }}
        className={cn(SEARCH_FIELD_CLASS, keyboardFocus && SEARCH_FIELD_KEYBOARD_CLASS)}
      >
        <Search aria-hidden="true" className={SEARCH_ICON_CLASS} />
        {fixedScope ? <ScopePill label={fixedScope.label} Icon={fixedScope.Icon} /> : null}
        <input
          ref={inputRef}
          value={term}
          onChange={(event) => {
            // A composition begun before the page hydrated sent no `compositionstart` this field saw; its input does say so.
            if ((event.nativeEvent as InputEvent).isComposing) onComposingChange(true)
            onTermChange(event.target.value)
          }}
          onFocus={() => {
            loadCombobox()
            if (scrollToTopOnFocus) containerRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' })
          }}
          onCompositionStart={() => onComposingChange(true)}
          // A task later: some browsers send the composition's last `input` after `compositionend`,
          // and it must reach this field, not one that has just replaced it.
          onCompositionEnd={() => window.setTimeout(() => onComposingChange(false), 0)}
          // A reader gone elsewhere is composing nowhere here.
          onBlur={() => onComposingChange(false)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            // There is no list to close yet, so Escape is its second stage at once: the field is emptied.
            if (event.key === 'Escape' && term) onTermChange('')
          }}
          // The combobox's input at rest, attribute for attribute: a screen reader meets the same field before and after.
          autoComplete="off"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          role="combobox"
          aria-expanded={false}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          placeholder={fixedScope && !placeholderProp ? t`Nume sau identificator...` : placeholder}
          aria-label={fixedScope ? `${fixedScope.label} · ${placeholder}` : placeholder}
          enterKeyHint="search"
          className={SEARCH_INPUT_CLASS}
        />
        <div className={SEARCH_ACTIONS_CLASS}>
          {term ? (
            <button
              type="button"
              aria-label={t`Șterge căutarea`}
              onClick={(event) => {
                onTermChange('')
                pointerFocusRef.current = event.detail > 0
                inputRef.current?.focus()
                pointerFocusRef.current = false
              }}
              className={SEARCH_CLEAR_CLASS}
            >
              <X className="size-4" />
            </button>
          ) : (
            <ShortcutHint />
          )}
        </div>
      </div>
      <p aria-live="polite" className="sr-only" />
      {failed && term ? (
        // Where the combobox's list would be: said once the reader is using the field, never for a background fetch alone.
        <div role="alert" className="absolute inset-x-0 top-full z-30 mt-1 rounded-lg border bg-card px-4 py-3 text-sm shadow-lg">
          <span className="text-destructive">{t`Căutarea nu a răspuns.`}</span>{' '}
          <button type="button" onClick={retryCombobox} className="font-medium text-foreground underline underline-offset-4">
            {t`Încearcă din nou`}
          </button>
        </div>
      ) : null}
    </div>
  )
}
