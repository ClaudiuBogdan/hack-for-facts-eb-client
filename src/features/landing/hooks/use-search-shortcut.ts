import { useEffect } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'

/**
 * Who answers ⌘K / Ctrl+K, so that one press opens one search.
 *
 * A page with a search of its own claims it: the landing's and the hubs' fields (they take the focus) and the
 * analytics quick actions (they open the site-wide search). The phone dock, in the app shell on every page, answers
 * it only where nothing on the page has claimed it.
 */
let claims = 0

/** The page's search takes ⌘K while it is mounted; the dock's stands down. */
export function useClaimSearchShortcut() {
  useEffect(() => {
    claims += 1
    return () => {
      claims -= 1
    }
  }, [])
}

/** A page's own opener of the site-wide search: claims ⌘K and opens on it (Cmd on Apple platforms, Ctrl elsewhere). */
export function usePageSearchShortcut(onOpen: () => void) {
  useClaimSearchShortcut()
  useHotkeys(
    'mod+k',
    (event) => {
      event.preventDefault()
      onOpen()
    },
    { enableOnFormTags: ['INPUT', 'TEXTAREA', 'SELECT'] },
  )
}

/** The dock's opener: ⌘K where the page has claimed nothing. */
export function useFallbackSearchShortcut(onOpen: () => void) {
  useHotkeys(
    'mod+k',
    (event) => {
      if (claims > 0) return
      event.preventDefault()
      onOpen()
    },
    { enableOnFormTags: ['INPUT', 'TEXTAREA', 'SELECT'] },
  )
}
