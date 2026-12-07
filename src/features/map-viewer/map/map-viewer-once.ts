/**
 * `load` run once and its promise kept, for every later call; a rejected promise is dropped (once it has rejected), so
 * the next call runs `load` again: a transient failure (a chunk that did not arrive) is not kept for the session.
 */
export function onceUntilRejected<T>(load: () => Promise<T>): () => Promise<T> {
  let kept: Promise<T> | null = null
  return () => {
    if (kept) return kept
    const started = load()
    kept = started
    started.catch(() => {
      if (kept === started) kept = null
    })
    return started
  }
}
