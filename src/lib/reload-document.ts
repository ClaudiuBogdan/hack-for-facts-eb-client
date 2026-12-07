type DocumentWindow = {
  readonly history: { readonly state: unknown; replaceState(state: unknown, unused: string, url: string): void }
  readonly location: { reload(): void }
}

/**
 * Loads `href` as a new document in place of the current history entry, keeping that entry's history state: a
 * `location.replace(href)` (the router's `reloadDocument`) drops it, and with it what a page keeps there, such as the
 * cookie settings' way back (gsc-duplicates-20261207). The address changes first, then the entry reloads.
 */
export function reloadDocumentAt(href: string, win: DocumentWindow = window): void {
  win.history.replaceState(win.history.state, '', href)
  win.location.reload()
}
