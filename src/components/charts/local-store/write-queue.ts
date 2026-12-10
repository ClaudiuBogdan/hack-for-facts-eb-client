/**
 * One line for every storage call of the chart store: tasks run one at a time in the order they were queued, so the
 * save made on entering a chart always lands before its first edit, and a read sees every write queued before it.
 *
 * `runLatest` is for edits: while an edit of a key waits its turn, a newer edit of that key takes its place (a title
 * typed fast becomes one write, not one per keystroke). Once it has started, the next edit queues anew. A task queued
 * with `run` is never replaced.
 */
export type WriteQueue = {
  readonly run: <T>(task: () => Promise<T>) => Promise<T>
  readonly runLatest: (key: string, task: () => Promise<void>) => Promise<void>
  /** Resolves when every task queued so far has finished, failed ones included. */
  readonly idle: () => Promise<void>
}

type WaitingEdit = { task: () => Promise<void>; readonly done: Promise<void> }

export function createWriteQueue(): WriteQueue {
  // Never rejects: a failed task reaches its own caller only, and the line moves on.
  let tail: Promise<unknown> = Promise.resolve()
  const waiting = new Map<string, WaitingEdit>()

  const run = <T>(task: () => Promise<T>): Promise<T> => {
    const result = tail.then(task)
    tail = result.catch(() => undefined)
    return result
  }

  const runLatest = (key: string, task: () => Promise<void>): Promise<void> => {
    const queued = waiting.get(key)
    if (queued) {
      queued.task = task
      return queued.done
    }
    const edit: { task: () => Promise<void> } = { task }
    const done = run(() => {
      waiting.delete(key)
      return edit.task()
    })
    waiting.set(key, Object.assign(edit, { done }))
    return done
  }

  return { run, runLatest, idle: () => tail.then(() => undefined) }
}
