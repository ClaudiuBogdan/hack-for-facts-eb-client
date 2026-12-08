import { useSyncExternalStore } from 'react'
import { useRouter } from '@tanstack/react-router'

function readHash(): string {
  const raw = window.location.hash.slice(1)
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/**
 * The fragment of the current address (`cifra-M01.residents`), or an empty
 * string on the server and during hydration. CSS `:target` only follows a full
 * page load or a plain anchor; a client-side navigation changes the address
 * without it, so a page that marks the element a reader arrived at reads the
 * fragment from here as well.
 */
export function useLocationHash(): string {
  const router = useRouter()
  return useSyncExternalStore(
    (notify) => {
      const unsubscribe = router.subscribe('onResolved', notify)
      window.addEventListener('hashchange', notify)
      return () => {
        unsubscribe()
        window.removeEventListener('hashchange', notify)
      }
    },
    readHash,
    () => '',
  )
}
