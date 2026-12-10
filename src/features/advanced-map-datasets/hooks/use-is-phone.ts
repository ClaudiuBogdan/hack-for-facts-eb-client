import { useSyncExternalStore } from 'react'

const PHONE = '(max-width: 767px)'

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(PHONE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const readPhone = () => window.matchMedia(PHONE).matches

/** The server, and the browser while it hydrates, know no screen: a wide one. */
const readServer = () => false

/** Below 768 px: the values show one compact row per UAT. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, readPhone, readServer)
}
