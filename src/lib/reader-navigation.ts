import type { AnyRouter } from '@tanstack/react-router'
import { currentReaderInput, readerInputSettled, type ReaderInput } from '@/lib/reader-input'

/**
 * Paint the answer to a click before the page it asked for. Once a link's
 * code and data are in (intent preload), the router commits a navigation
 * inside the click or keydown that started it: the old page's teardown and
 * the new page's render, 300–450ms at 4x CPU, all land before the browser
 * paints the first frame after the input, and that is what Interaction to
 * Next Paint counts. A navigation started by the reader (`reader-input.ts`)
 * therefore waits for its key to come up and for one painted frame, then
 * goes ahead as it would have; everything else (a script's navigate, a
 * redirect, Back and Forward, which never come here) goes ahead at once.
 * Measured on the landing at 4x: a sidebar link 456 → 24ms, Enter on a
 * search result 376 → 160ms.
 *
 * Wrapped at `buildAndCommitLocation`, where `navigate` and `<Link>` both
 * arrive, so the location is built when it is committed: a relative change
 * made during the wait (`search: (previous) => …`) builds on the one waiting,
 * as it would have on the page it committed. The reader's navigations keep
 * their order: while one waits, a later one queues behind it, the last one
 * winning. A navigation no reader started does not wait behind them: a
 * search box's debounced filter firing during the wait commits at once, and
 * the page the reader asked for still lands after it, built on it.
 * Back or Forward during the wait drops the reader's waiting navigations:
 * the reader has gone elsewhere, and a push on top would cut the forward
 * history. Browser only.
 */
export function paintBeforeReaderNavigation(router: AnyRouter): void {
  const buildAndCommit = router.buildAndCommitLocation
  let queue: Promise<void> | undefined
  // The navigations the waiting input asked for. They commit together, in order, in one go: React's sync render runs
  // in a microtask, and a gap between two commits would draw the page in between (the chart editor's "add series"
  // writes the series, then switches the view; the view in between reads the new series' figures).
  let batch: { readonly input: ReaderInput; readonly commits: Array<(go: boolean) => void> } | undefined
  router.buildAndCommitLocation = (options) => {
    const input = currentReaderInput()
    if (!input) return buildAndCommit(options)
    // A `<Link>` names the location it was drawn on. What was added to the address during the wait is not in it, so the
    // location is built on the one of the moment it is committed.
    const asked = { ...options, _fromLocation: undefined }
    return new Promise<void>((resolve, reject) => {
      const commit = (go: boolean) => {
        if (!go) return resolve()
        try {
          resolve(buildAndCommit(asked))
        } catch (error) {
          reject(error)
        }
      }
      if (batch?.input === input) {
        batch.commits.push(commit)
        return
      }
      const own = { input, commits: [commit] }
      batch = own
      // Back, Forward or go(n) while these wait: the reader has gone elsewhere, and they are dropped. Watched only for
      // the wait: router-core loads a commit itself only while nothing listens to its history, so a listener for good,
      // set before <Transitioner> mounts, would leave a redirect at the start (a placeholder chart link) never loaded.
      let popped = false
      const unwatch = router.history.subscribe(({ action }: { readonly action: { readonly type: string } }) => {
        if (action.type !== 'PUSH' && action.type !== 'REPLACE') popped = true
      })
      // The next input's navigations go after these have committed.
      const done: Promise<void> = (queue ?? Promise.resolve())
        .then(() => readerInputSettled(input))
        .then(() => {
          unwatch()
          if (batch === own) batch = undefined
          if (queue === done) queue = undefined
          for (const run of own.commits) run(!popped)
        })
      queue = done
    })
  }
}
