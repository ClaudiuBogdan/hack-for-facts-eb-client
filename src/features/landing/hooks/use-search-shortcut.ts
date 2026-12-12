import { useEffect } from 'react'
import { isSearchShortcut } from '../components/search/search-field'

/**
 * Who answers ⌘K / Ctrl+K, so that one press opens one search.
 *
 * A page with a search of its own claims it: the landing's and the hubs' fields (they take the focus) and the
 * analytics quick actions (they open the site-wide search). The phone dock, in the app shell on every page, answers
 * it only where nothing on the page has claimed it.
 */
let claims = 0

declare global {
  interface Window {
    /** The claims, for the landing head's early ⌘K (`search-shortcut-script.ts`): it stands down once there is one. */
    __searchShortcutClaims?: number
  }
}

/** The page's search takes ⌘K while it is mounted; the dock's stands down, and so does the landing head's early one. */
export function useClaimSearchShortcut() {
  useEffect(() => {
    claims += 1
    window.__searchShortcutClaims = claims
    return () => {
      claims -= 1
      window.__searchShortcutClaims = claims
    }
  }, [])
}

// A native listener can take the very first press. The full hotkey library loads with the tools that use it.
function useSearchKey({ onOpen, fallback }: { readonly onOpen: () => void; readonly fallback: boolean }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isSearchShortcut(event) || event.isComposing || (event.target instanceof HTMLElement && event.target.isContentEditable)) return
      if (fallback && (claims > 0 || event.defaultPrevented)) return
      event.preventDefault()
      onOpen()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onOpen, fallback])
}

/** A page's own opener of the site-wide search: claims ⌘K and opens on it (Cmd on Apple platforms, Ctrl elsewhere). */
export function usePageSearchShortcut(onOpen: () => void) {
  useClaimSearchShortcut()
  useSearchKey({ onOpen, fallback: false })
}

/**
 * The dock's opener: ⌘K where the page has claimed nothing, and nothing has taken the press already — the landing
 * head's early ⌘K focuses the field before the field's own claim is in (`search-shortcut-script.ts`).
 */
export function useFallbackSearchShortcut(onOpen: () => void) {
  useSearchKey({ onOpen, fallback: true })
}
