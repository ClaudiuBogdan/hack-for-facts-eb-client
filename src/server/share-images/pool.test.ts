// The drawing process may die at any moment: at start, in the middle of a drawing, while others wait. Real processes
// with small programs of their own; one of them ends itself where the real one would be aborted by its native code.
import { execFile, execFileSync, type ChildProcess } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ShareWorkerPool, type Drawing } from './pool'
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
  vi.useRealTimers()
  vi.restoreAllMocks()
  for (const child of children.splice(0)) child.kill('SIGKILL')
  rmSync(folder, { recursive: true, force: true })
})

/** What the processes of this test wrote down, one word each. */
const noted = (word: string) => readFileSync(notes, 'utf8').split('\n').filter((line) => line.startsWith(word))
const job = (title: string): RenderMessage => ({ id: 'map', locale: 'ro', data: { title, image: null } })
/** The bytes as numbers: they come from another realm than the test's. */
const numbers = (drawing: Drawing) => (typeof drawing === 'string' || drawing === null ? drawing : Array.from(drawing))
const soon = () => AbortSignal.timeout(8000)
const DIE = "process.kill(process.pid, 'SIGKILL')"

/**
 * A drawing process: it notes its start, says it is ready and answers each job with the length of its title. A title
 * that starts with „die" ends the process, one with „hang" keeps it busy for good, one with „slow" takes a moment.
 */
const drawer = (atStart = '') => `
  const { appendFileSync, readFileSync } = require('node:fs')
  const note = word => appendFileSync(${JSON.stringify(notes)}, word + '\\n')
  note('start ' + process.pid)
  ${atStart}
  process.on('disconnect', () => process.exit())
  process.on('message', ({ data: { title } }) => {
    note('job ' + title)
    if (title.startsWith('die')) ${DIE}
    if (title.startsWith('hang')) for (;;);
    setTimeout(() => process.send(Uint8Array.of(title.length)), title.startsWith('slow') ? 600 : 0)
  })
  process.send('ready')`
/** Moves the clock on, and only the clock: every timer and process keeps its own time. */
const later = (ms: number) => {
  const now = Date.now()
  vi.useFakeTimers({ toFake: ['Date'], now: now + ms })
}
const quiet = () => vi.spyOn(process.stderr, 'write').mockReturnValue(true)

describe('the drawing process', () => {
  it('draws one job after another in the same process', async () => {
    const pool = new ShareWorkerPool({ program: drawer() })
    const answers = await Promise.all(['a', 'bb', 'ccc'].map((title) => pool.run(job(title), soon())))
    expect(answers.map(numbers)).toEqual([[1], [2], [3]])
    expect(noted('start')).toHaveLength(1)
  })

  it('knows nothing of the server\'s settings', async () => {
    vi.stubEnv('SECRET_FOR_TEST', 'x')
    const pool = new ShareWorkerPool({ program: drawer("note('env ' + Object.keys(process.env).join())") })
    await pool.run(job('a'), soon())
    expect(noted('env').join()).not.toContain('SECRET_FOR_TEST')
    vi.unstubAllEnvs()
  })

  it('gives way to the server when both want the processor', async () => {
    const pool = new ShareWorkerPool({ program: drawer("note('priority ' + require('node:os').getPriority())") })
    await pool.run(job('a'), soon())
    expect(noted('priority')).toEqual(['priority 10'])
  })

  it('dies in the middle of a drawing: that one gets no picture, those who wait are drawn by a new process', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer() })
    const answers = await Promise.all(['a', 'die', 'ccc', 'dddd'].map((title) => pool.run(job(title), soon())))
    expect(answers.map(numbers)).toEqual([[1], null, [3], [4]])
    expect(noted('start')).toHaveLength(2)
  })

  it('is not killed twice by the same data, neither later nor by one already waiting', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer() })
    expect(await Promise.all([pool.run(job('die'), soon()), pool.run(job('die'), soon())])).toEqual([null, null])
    expect(await pool.run(job('die'), soon())).toBeNull()
    expect(noted('job die')).toHaveLength(1)
    expect(await pool.run(job('die too'), soon())).toBeNull()
    expect(noted('job die')).toHaveLength(2)
    later(9 * 60_000)
    expect(await pool.run(job('die'), soon())).toBeNull()
    expect(noted('job die')).toHaveLength(2)
    later(60_000)
    await pool.run(job('die'), soon())
    expect(noted('job die')).toHaveLength(3)
  })

  it('dies at start: whoever waits is told at once, and it is not started again before its time', async () => {
    quiet()
    const broken = join(folder, 'broken')
    writeFileSync(broken, '')
    const pool = new ShareWorkerPool({ program: drawer(`try { readFileSync(${JSON.stringify(broken)}); process.exit(1) } catch {}`) })
    expect(await Promise.all([pool.run(job('a'), soon()), pool.run(job('bb'), soon())])).toEqual(['busy', 'busy'])
    expect(await pool.run(job('a'), soon())).toBe('busy')
    expect(noted('start')).toHaveLength(1)
    later(1000)
    expect(await pool.run(job('a'), soon())).toBe('busy')
    expect(noted('start')).toHaveLength(2)
    // The second failure in a row doubles the pause.
    later(1000)
    expect(await pool.run(job('a'), soon())).toBe('busy')
    expect(noted('start')).toHaveLength(2)
    rmSync(broken)
    later(1000)
    expect(numbers(await pool.run(job('a'), soon()))).toEqual([1])
    expect(noted('start')).toHaveLength(3)
  })

  it('cannot be started at all: the caller is told, nothing is thrown', async () => {
    quiet()
    const node = process.execPath
    process.execPath = '/no/such/node'
    try {
      expect(await new ShareWorkerPool({ program: drawer() }).run(job('a'), soon())).toBe('busy')
    } finally {
      process.execPath = node
    }
  })

  it('never says it is ready: it is ended after the time a start may take', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: "process.on('message', () => {})", startMs: 300 })
    expect(await pool.run(job('a'), soon())).toBe('busy')
  })

  it('hangs in a drawing: it is ended after the time a drawing may take, and the next one is drawn', async () => {
    quiet()
    const pool = new ShareWorkerPool({ program: drawer(), drawMs: 1000 })
    expect((await Promise.all([pool.run(job('hang'), soon()), pool.run(job('bb'), soon())])).map(numbers)).toEqual([null, [2]])
    expect(await pool.run(job('hang'), soon())).toBeNull()
    expect(noted('job hang')).toHaveLength(1)
  })

  it('takes too much memory for a drawing: it ends alone, before the server\'s memory does', async () => {
    quiet()
    const fill = "const rows = []; for (let i = 0; i < 400; i++) rows.push(Array.from({ length: 100_000 }, (_, n) => n + 0.5)); note('filled ' + rows.length)"
    const pool = new ShareWorkerPool({ program: drawer().replace("if (title.startsWith('hang'))", `if (title.startsWith('big')) { ${fill} }\n    if (title.startsWith('hang'))`), drawMs: 8000 })
    expect((await Promise.all([pool.run(job('big'), soon()), pool.run(job('bb'), soon())])).map(numbers)).toEqual([null, [2]])
    expect(noted('job big')).toHaveLength(1)
    expect(noted('filled')).toHaveLength(0)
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
    expect(numbers(await drawing)).toEqual([8])
    expect(numbers(await last)).toEqual([3])
    expect(noted('job bb')).toHaveLength(0)
    expect(noted('start')).toHaveLength(1)
    expect(await pool.run(job('a'), AbortSignal.abort())).toBeNull()
  })

  it('writes down that it died and for which kind of card, and nothing of the data', async () => {
    const lines = quiet()
    await new ShareWorkerPool({ program: drawer() }).run(job('die, Fabrica de Probă SA'), soon())
    await new ShareWorkerPool({ program: 'process.exit(3)' }).run(job('Fabrica de Probă SA'), soon())
    expect(lines.mock.calls.map(([line]) => line)).toEqual([
      '{"event":"transparenta.share-image.process-died","kind":"map","code":null,"signal":"SIGKILL"}\n',
      '{"event":"transparenta.share-image.start-failed","code":3,"signal":null}\n',
    ])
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

  /** A server of its own that has drawn one card with the real drawing program, then does `last`. */
  async function server(last: string) {
    const [entry, program, outfile] = ['entry.ts', 'program.mjs', 'server.mjs'].map((name) => join(folder, name)) as [string, string, string]
    const note = `{ const note = word => require('node:fs').appendFileSync(${JSON.stringify(notes)}, word + '\\n'); note('start ' + process.pid); process.on('message', () => note('job')) }\n`
    writeFileSync(program, `export default ${JSON.stringify(note + realProgram)}`)
    writeFileSync(entry, `import { ShareWorkerPool } from ${JSON.stringify(resolve('src/server/share-images/pool.ts'))}
      const pool = new ShareWorkerPool()
      const job = title => ({ id: 'map', locale: 'ro', data: { title, image: null } })
      await pool.run(job('a'), AbortSignal.timeout(8000))
      ${last}`)
    execFileSync(resolve('node_modules/.bin/esbuild'), [entry, '--bundle', '--platform=node', '--format=esm', `--alias:virtual:share-image-worker=${program}`, `--outfile=${outfile}`], { stdio: 'pipe' })
    const child = execFile(process.execPath, [outfile])
    children.push(child)
    const ended = new Promise<NodeJS.Signals | null>((done) => child.once('exit', (_, signal) => done(signal)))
    await vi.waitFor(() => expect(noted('start')).toHaveLength(1), { timeout: 8000 })
    return { child, ended, drawing: Number(noted('start')[0]!.split(' ')[1]) }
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
})
