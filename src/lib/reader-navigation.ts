import type { AnyRouter } from '@tanstack/react-router'
import { currentReaderInput, readerInputSettled } from '@/lib/reader-input'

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
  // Counts Back, Forward and go(n): a waiting navigation commits only if none came since it was asked for.
  let pops = 0
  router.history.subscribe(({ action }: { readonly action: { readonly type: string } }) => {
    if (action.type !== 'PUSH' && action.type !== 'REPLACE') pops++
  })
  router.buildAndCommitLocation = (options) => {
    const input = currentReaderInput()
    if (!input) return buildAndCommit(options)
    const asked = pops
    const turn = (queue ?? Promise.resolve()).then(() => readerInputSettled(input))
    const committed = turn.then(() => (pops === asked ? buildAndCommit(options) : undefined))
    // Runs after the commit above has started: the next in line goes after it.
    const done: Promise<void> = turn.then(() => {
      if (queue === done) queue = undefined
    })
    queue = done
    return committed
  }
}
