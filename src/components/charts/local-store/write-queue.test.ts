import { describe, expect, it } from 'vitest'
import { createWriteQueue } from './write-queue'

/** A task that records its name when it runs, and finishes only when `release` is called. */
function gate() {
  let release!: () => void
  const done = new Promise<void>((resolve) => (release = resolve))
  return { done, release }
}

describe('createWriteQueue', () => {
  it('runs tasks one at a time, in the order they were queued', async () => {
    const queue = createWriteQueue()
    const ran: string[] = []
    const first = gate()
    const a = queue.run(async () => {
      ran.push('a:start')
      await first.done
      ran.push('a:end')
    })
    const b = queue.run(async () => {
      ran.push('b')
    })
    await Promise.resolve()
    expect(ran).toEqual(['a:start'])
    first.release()
    await Promise.all([a, b])
    expect(ran).toEqual(['a:start', 'a:end', 'b'])
  })

  it('gives each caller its own task’s value', async () => {
    const queue = createWriteQueue()
    await expect(queue.run(async () => 7)).resolves.toBe(7)
  })

  it('keeps going after a task fails, and the failure reaches only its own caller', async () => {
    const queue = createWriteQueue()
    const failed = queue.run(async () => {
      throw new Error('boom')
    })
    const next = queue.run(async () => 'after')
    await expect(failed).rejects.toThrow('boom')
    await expect(next).resolves.toBe('after')
  })

  it('collapses edits of one key that have not started into the latest, in the first one’s place', async () => {
    const queue = createWriteQueue()
    const ran: string[] = []
    const busy = gate()
    const head = queue.run(async () => {
      await busy.done
      ran.push('head')
    })
    const e1 = queue.runLatest('chart-a', async () => void ran.push('a1'))
    const other = queue.run(async () => void ran.push('other'))
    const e2 = queue.runLatest('chart-a', async () => void ran.push('a2'))
    const e3 = queue.runLatest('chart-a', async () => void ran.push('a3'))
    busy.release()
    await Promise.all([head, e1, other, e2, e3])
    expect(ran).toEqual(['head', 'a3', 'other'])
  })

  it('queues an edit anew once the earlier edit of that key has started', async () => {
    const queue = createWriteQueue()
    const ran: string[] = []
    const started = gate()
    const finish = gate()
    const e1 = queue.runLatest('chart-a', async () => {
      ran.push('a1')
      started.release()
      await finish.done
    })
    await started.done
    const e2 = queue.runLatest('chart-a', async () => void ran.push('a2'))
    finish.release()
    await Promise.all([e1, e2])
    expect(ran).toEqual(['a1', 'a2'])
  })

  it('never folds a plain task into an edit of the same key', async () => {
    const queue = createWriteQueue()
    const ran: string[] = []
    const busy = gate()
    const head = queue.run(async () => {
      await busy.done
    })
    const save = queue.run(async () => void ran.push('save a'))
    const edit = queue.runLatest('chart-a', async () => void ran.push('edit a'))
    busy.release()
    await Promise.all([head, save, edit])
    expect(ran).toEqual(['save a', 'edit a'])
  })

  it('reports when every queued task has finished', async () => {
    const queue = createWriteQueue()
    const ran: string[] = []
    void queue.run(async () => void ran.push('a'))
    void queue.runLatest('k', async () => void ran.push('b'))
    await queue.idle()
    expect(ran).toEqual(['a', 'b'])
  })
})
