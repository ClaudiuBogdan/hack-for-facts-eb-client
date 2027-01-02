/**
 * The newest word this tab has on whether an act may be quoted. The route's loader writes it, in the browser only: "no"
 * as it begins to read, then what the answer says. The page asks here beside what the router shows, because the router may
 * render the answer it kept once more after a newer one has been read. An act known only from the server's page has no
 * word yet, and that page's own answer counts.
 */
const newest = new Map<string, boolean>()
const listeners = new Set<() => void>()

export function noteActQuoting(actId: string, allowed: boolean): void {
  newest.set(actId, allowed)
  for (const listener of listeners) listener()
}

export function subscribeActQuoting(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const isActQuotingAllowed = (actId: string): boolean => newest.get(actId) !== false
