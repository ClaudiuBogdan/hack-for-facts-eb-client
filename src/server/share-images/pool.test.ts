// The drawing process may die at any moment: at start, in the middle of a drawing, while others wait. Real processes
// with small programs of their own; one of them ends itself where the real one would be aborted by its native code.
import { execFile, execFileSync, type ChildProcess } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShareWorkerPool } from './pool'
import { TALK, textOf } from './pool.fixture'
import realProgram from 'virtual:share-image-worker'
import type { RenderMessage } from './worker'

let folder: string
let notes: string
const children: ChildProcess[] = []
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'share-pool-'))
  notes = join(folder, 'notes')
  writeFileSync(notes, '')
})
afterEach(() => {
  vi.restoreAllMocks()
  for (const child of children.splice(0)) child.kill('SIGKILL')
  rmSync(folder, { recursive: true, force: true })
})

/** What the processes of this test wrote down, one word each. */
const noted = (word: string) => readFileSync(notes, 'utf8').split('\n').filter((line) => line.startsWith(word))
const job = (title: string, id: 'map' | 'company' = 'map') => ({ id, locale: 'ro', data: { title, image: null } }) as RenderMessage
const soon = () => AbortSignal.timeout(8000)

/**
 * A drawing process: it notes its start, says it is ready and draws the title of each job. A title that starts with
 * „abort" ends it as native code does, „killed" as somebody else does; „hang" keeps it busy for good, „slow" for a moment.
 */
const drawer = (atStart = '', onJob = '') => `
  ${TALK}
  const { appendFileSync, readFileSync } = require('node:fs')
  const note = word => appendFileSync(${JSON.stringify(notes)}, word + '\\n')
  note('start ' + process.pid)
  ${atStart}
  serve((job, title) => {
    note('job ' + title)
    if (title.startsWith('abort')) return process.kill(process.pid, 'SIGABRT')
    if (title.startsWith('killed')) return process.kill(process.pid, 'SIGKILL')
    if (title.startsWith('hang')) for (;;);
    ${onJob}
    setTimeout(() => answer(job, picture(title)), title.startsWith('slow') ? 600 : 0)
  })`
/** Moves the clock on, and only the clock: every timer and process keeps its own time. */
const later = (ms: number) => {
  const now = performance.now()
  vi.spyOn(performance, 'now').mockImplementation(() => now + ms)
}
const quiet = () => vi.spyOn(process.stderr, 'write').mockReturnValue(true)
/** All jobs asked at once, and what each one got. */
const all = async (pool: ShareWorkerPool, jobs: readonly (string | RenderMessage)[]) =>
  (await Promise.all(jobs.map((asked) => pool.run(typeof asked === 'string' ? job(asked) : asked, soon())))).map(textOf)
const one = async (pool: ShareWorkerPool, asked: string | RenderMessage) => (await all(pool, [asked]))[0]

describe('the drawing process', () => {
  it('draws one job after another in the same process', async () => {
    const pool = new ShareWorkerPool({ program: drawer() })
    expect(await all(pool, ['a', 'bb', 'ccc'])).toEqual(['a', 'bb', 'ccc'])
    expect(noted('start')).toHaveLength(1)
  })

  it('knows nothing of the server\'s settings', async () => {
    vi.stubEnv('SECRET_FOR_TEST', 'x')
    await one(new ShareWorkerPool({ program: drawer("note('env ' + Object.keys(process.env).join())") }), 'a')
    expect(noted('env').join()).not.toContain('SECRET_FOR_TEST')
    vi.unstubAllEnvs()
  })

  it('gives way to the server when both want the processor', async () => {
    await one(new ShareWorkerPool({ program: drawer("note('priority ' + require('node:os').getPriority())") }), 'a')
    expect(noted('priority')).toEqual(['priority 10'])
  })

  it('aborts in a drawing: that one is told to ask again, those who wait are drawn by a new process', async () => {
    quiet()
    expect(await all(new ShareWorkerPool({ program: drawer() }), ['a', 'abort', 'ccc', 'dddd'])).toEqual(['a', 'busy', 'ccc', 'dddd'])
    expect(noted('start')).toHaveLength(2)
  })

  it('is not aborted twice by the same data for ten minutes, neither later nor by one already waiting', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer() })
    expect(await all(pool, ['abort', 'abort'])).toEqual(['busy', null])
    expect(await one(pool, 'abort')).toBeNull()
    expect(noted('job abort')).toHaveLength(1)
    later(9 * 60_000)
    expect(await one(pool, 'abort')).toBeNull()
    expect(noted('job abort')).toHaveLength(1)
    later(60_000)
    expect(await one(pool, 'abort')).toBe('busy')
    expect(noted('job abort')).toHaveLength(2)
  })

  it('is killed from outside: the data at hand are not to blame until it happens to them twice', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer() })
    expect(await one(pool, 'killed')).toBe('busy')
    expect(await one(pool, 'killed')).toBe('busy')
    expect(noted('job killed')).toHaveLength(2)
    // Not drawn for a while, but still „busy": nobody has shown that these data can have no picture.
    expect(await one(pool, 'killed')).toBe('busy')
    expect(noted('job killed')).toHaveLength(2)
    later(10 * 60_000)
    expect(await one(pool, 'killed')).toBe('busy')
    expect(noted('job killed')).toHaveLength(3)
  })

  it('remembers a bounded number of data, the oldest forgotten first', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer(), remembered: 2 })
    for (const title of ['abort 1', 'a', 'abort 2', 'b', 'abort 3']) await one(pool, title)
    expect(await all(pool, ['abort 2', 'abort 3'])).toEqual([null, null])
    expect(noted('job abort 1')).toHaveLength(1)
    await one(pool, 'abort 1')
    expect(noted('job abort 1')).toHaveLength(2)
  })

  it('dies three times in a row over one kind of card: that kind pauses, the others go on', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer() })
    expect(await all(pool, ['abort 1', 'abort 2', 'abort 3', 'm', job('c', 'company')])).toEqual(['busy', 'busy', 'busy', 'busy', 'c'])
    expect(await one(pool, 'm')).toBe('busy')
    later(30_000)
    expect(await one(pool, 'm')).toBe('m')
    // One good drawing, and the kind is counted from the beginning.
    expect(await all(pool, ['abort 4', 'abort 5', 'm'])).toEqual(['busy', 'busy', 'm'])
  })

  it('dies at start: whoever waits is told at once, and it is not started again before its time', async () => {
    quiet()
    const broken = join(folder, 'broken')
    writeFileSync(broken, '')
    const pool = new ShareWorkerPool({ program: drawer(`try { readFileSync(${JSON.stringify(broken)}); process.exit(1) } catch {}`) })
    expect(await all(pool, ['a', 'bb'])).toEqual(['busy', 'busy'])
    expect(await one(pool, 'a')).toBe('busy')
    expect(noted('start')).toHaveLength(1)
    later(1000)
    expect(await one(pool, 'a')).toBe('busy')
    expect(noted('start')).toHaveLength(2)
    // The second failure in a row doubles the pause.
    later(1000)
    expect(await one(pool, 'a')).toBe('busy')
    expect(noted('start')).toHaveLength(2)
    rmSync(broken)
    later(1000)
    expect(await one(pool, 'a')).toBe('a')
    expect(noted('start')).toHaveLength(3)
  })

  it('cannot be started at all: the caller is told, nothing is thrown', async () => {
    quiet()
    const node = process.execPath
    process.execPath = '/no/such/node'
    try {
      expect(await one(new ShareWorkerPool({ program: drawer() }), 'a')).toBe('busy')
    } finally {
      process.execPath = node
    }
  })

  it('never says it is ready: it is ended after the time a start may take', async () => {
    quiet()
    expect(await one(new ShareWorkerPool({ program: 'setInterval(() => {}, 1000)', startMs: 300 }), 'a')).toBe('busy')
  })

  it('hangs in a drawing: it is ended after the time a drawing may take, and the next one is drawn', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer(), drawMs: 1000 })
    expect(await all(pool, ['hang', 'bb'])).toEqual(['busy', 'bb'])
  })

  it('takes too much memory for a drawing: it ends alone, before the server\'s memory does', async () => {
    quiet()
    const fill = "if (title === 'big') { const rows = []; for (let i = 0; i < 400; i++) rows.push(Array.from({ length: 100_000 }, (_, n) => n + 0.5)); note('filled ' + rows.length) }"
    expect(await all(new ShareWorkerPool({ program: drawer('', fill), drawMs: 8000 }), ['big', 'bb'])).toEqual(['busy', 'bb'])
    expect(noted('job big')).toHaveLength(1)
    expect(noted('filled')).toHaveLength(0)
  })

  it('has grown past 600 MB after a drawing: the picture is good, the next one comes from a new process', async () => {
    const pool = new ShareWorkerPool({ program: drawer('', "if (title.startsWith('grown')) return answer(job, picture(title), title === 'grown' ? 601 : 600)") })
    expect(await all(pool, ['grown not quite', 'a'])).toEqual(['grown not quite', 'a'])
    expect(noted('start')).toHaveLength(1)
    expect(await all(pool, ['grown', 'bb'])).toEqual(['grown', 'bb'])
    expect(noted('start')).toHaveLength(2)
  })

  it('goes on when a caller leaves: a waiting job is dropped, a drawing under way is finished', async () => {
    const pool = new ShareWorkerPool({ program: drawer() })
    const [first, second] = [new AbortController(), new AbortController()]
    const drawing = pool.run(job('slow one'), first.signal)
    const waiting = pool.run(job('bb'), second.signal)
    const last = pool.run(job('ccc'), soon())
    await vi.waitFor(() => expect(noted('job slow')).toHaveLength(1), { timeout: 5000 })
    first.abort()
    second.abort()
    expect(await waiting).toBeNull()
    expect(textOf(await drawing)).toBe('slow one')
    expect(textOf(await last)).toBe('ccc')
    expect(noted('job bb')).toHaveLength(0)
    expect(noted('start')).toHaveLength(1)
    expect(await pool.run(job('a'), AbortSignal.abort())).toBeNull()
  })

  it('writes down that it died and for which kind of card, and nothing of the data', async () => {
    const lines = quiet()
    await one(new ShareWorkerPool({ program: drawer() }), 'abort, Fabrica de Probă SA')
    await one(new ShareWorkerPool({ program: 'process.exit(3)' }), 'Fabrica de Probă SA')
    expect(lines.mock.calls.map(([line]) => line)).toEqual([
      '{"event":"transparenta.share-image.process-died","kind":"map","code":null,"signal":"SIGABRT"}\n',
      '{"event":"transparenta.share-image.start-failed","code":3,"signal":null}\n',
    ])
  })
})

describe('an answer the pool cannot trust', () => {
  it.each([
    ['a second answer to the same job', "answer(job, picture(title)); answer(job, picture(title))"],
    ['a second answer that comes later', "answer(job, picture(title)); setTimeout(() => answer(job, picture(title)), 20)"],
    ['the number of another job', "answer(job + 1, picture(title))"],
    ['bytes that are no PNG', "answer(job, Buffer.from('GIF89a, and more'))"],
    ['bytes in no order at all', "channel.write(Buffer.from([0, 0, 0, 8, 1, 2, 3, 4, 5, 6, 7, 8, 9]))"],
    ['more bytes than it said', "answer(job, picture(title)); channel.write('more')"],
    ['a length nobody would believe', "channel.write(Buffer.concat([Buffer.from([job, 0, 0, 0, 1, 0, 0, 0]), Buffer.alloc(4, 255)]))"],
    ['a length no picture has', "const head = Buffer.alloc(12); head.writeUInt32LE(job, 0); head.writeUInt32LE(1, 4); head.writeUInt32LE(9 * 1024 * 1024, 8); channel.write(head)"],
    ['a closed channel', "channel.removeAllListeners('close'); setInterval(() => {}, 1000); channel.destroy()"],
  ])('%s: that process ends, and no job gets anything but its own picture', async (_, odd) => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer('', `if (title === 'odd') { ${odd}; return }`), drawMs: 1500 })
    const slow = ['slow b', 'slow c']
    const answers = await all(pool, ['a', 'odd', ...slow])
    for (const [index, title] of ['a', 'odd', ...slow].entries()) expect(['busy', title]).toContain(answers[index])
    expect(noted('start')).toHaveLength(2)
    expect(await all(pool, slow)).toEqual(slow)
  })

  it('a length no picture has is refused from its head alone, not after the time a drawing may take', async () => {
    quiet()
    const huge = "if (title === 'odd') { const head = Buffer.alloc(12); head.writeUInt32LE(job, 0); head.writeUInt32LE(1, 4); head.writeUInt32LE(9 * 1024 * 1024, 8); return channel.write(head) }"
    const pool = new ShareWorkerPool({ program: drawer('', huge), drawMs: 60_000 })
    expect(await one(pool, 'odd')).toBe('busy')
    expect(await one(pool, 'bb')).toBe('bb')
  })

  it('a channel closed while nothing is asked: the next job is drawn by a new process', async () => {
    const closes = "if (title === 'odd') { answer(job, picture(title)); channel.removeAllListeners('close'); setInterval(() => {}, 1000); return channel.end() }"
    const pool = new ShareWorkerPool({ program: drawer('', closes) })
    expect(await one(pool, 'odd')).toBe('odd')
    await sleep(100)
    expect(await one(pool, 'bb')).toBe('bb')
    expect(noted('start')).toHaveLength(2)
  })

  it('data that cannot be sent: the caller is told, and the process is not troubled with it', async () => {
    const pool = new ShareWorkerPool({ program: drawer() })
    const unsendable = { ...job('x'), data: { title: 'x', image: 1n } } as unknown as RenderMessage
    expect(await all(pool, ['a', unsendable, 'bb'])).toEqual(['a', 'busy', 'bb'])
    expect(await one(pool, unsendable)).toBe('busy')
    expect(noted('start')).toHaveLength(1)
    expect(noted('job x')).toHaveLength(0)
  })
})

describe('the end of the server', () => {
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }

  /** The real drawing program; it notes its start and each job it is given. */
  const watched = () => `{ const note = word => require('node:fs').appendFileSync(${JSON.stringify(notes)}, word + '\\n'); note('start ' + process.pid); const parse = JSON.parse; JSON.parse = text => { note('job'); return parse(text) } }\n${realProgram}`

  /** A server of its own that has drawn one card with the real drawing program, then does `last`. */
  async function server(last: string, { program: source = watched(), shell = 'exec "$@"' } = {}) {
    const [entry, program, outfile] = ['entry.ts', 'program.mjs', 'server.mjs'].map((name) => join(folder, name)) as [string, string, string]
    writeFileSync(program, `export default ${JSON.stringify(source)}`)
    writeFileSync(entry, `import { ShareWorkerPool } from ${JSON.stringify(resolve('src/server/share-images/pool.ts'))}
      const pool = new ShareWorkerPool()
      const job = title => ({ id: 'map', locale: 'ro', data: { title, image: null } })
      await pool.run(job('a'), AbortSignal.timeout(8000))
      ${last}`)
    execFileSync(resolve('node_modules/.bin/esbuild'), [entry, '--bundle', '--platform=node', '--format=esm', `--alias:virtual:share-image-worker=${program}`, `--outfile=${outfile}`], { stdio: 'pipe' })
    const child = execFile('/bin/sh', ['-c', shell, 'sh', process.execPath, outfile])
    children.push(child)
    const log: string[] = []
    for (const stream of [child.stdout, child.stderr]) stream?.on('data', (text) => log.push(String(text)))
    const ended = new Promise<NodeJS.Signals | null>((done) => child.once('exit', (_, signal) => done(signal)))
    await vi.waitFor(() => expect(noted('start')).toHaveLength(1), { timeout: 8000 })
    return { child, ended, log, drawing: Number(noted('start')[0]!.split(' ')[1]) }
  }

  it('comes by itself when nothing is left to do: an idle drawing process does not hold it', async () => {
    const { ended, drawing } = await server('')
    expect(await ended).toBeNull()
    await vi.waitFor(() => expect(alive(drawing)).toBe(false), { timeout: 3000 })
  })

  it('takes the drawing process with it, even when the server is killed in the middle of a drawing', async () => {
    const { child, ended, drawing } = await server("for (let n = 0; n < 40; n++) void pool.run(job('Harta ' + n), AbortSignal.timeout(8000)); setInterval(() => {}, 1000)")
    await vi.waitFor(() => expect(noted('job').length).toBeGreaterThan(2), { timeout: 5000, interval: 5 })
    expect(noted('job').length).toBeLessThan(40)
    expect(alive(drawing)).toBe(true)
    child.kill('SIGKILL')
    expect(await ended).toBe('SIGKILL')
    await vi.waitFor(() => expect(alive(drawing)).toBe(false), { timeout: 3000 })
  })

  it('ends a drawing process that hangs, when the server ends in good order', async () => {
    const { ended, drawing } = await server("void pool.run(job('hang'), AbortSignal.timeout(8000)); setTimeout(() => process.exit(), 300)", { program: drawer() })
    expect(await ended).toBeNull()
    expect(noted('job hang')).toHaveLength(1)
    await vi.waitFor(() => expect(alive(drawing)).toBe(false), { timeout: 3000 })
  })

  it('keeps the drawing process from writing a memory dump or a word of its own into the server\'s log', async () => {
    const talks = drawer("note('dump ' + process.report.getReport().userLimits.core_file_size_blocks.soft); console.log('a name'); console.error('a name')")
    // The server itself may dump as much as this machine lets it.
    const { log, ended } = await server('', { program: talks, shell: 'ulimit -S -c "$(ulimit -H -c)"; exec "$@"' })
    await ended
    expect(noted('dump')).toEqual(['dump 0'])
    expect(log).toEqual([])
  })
})
