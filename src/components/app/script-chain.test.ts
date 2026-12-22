import { describe, expect, it, vi } from 'vitest'
import { CATALOG_PARTS, FULL_CATALOGUE_STORED } from '../../lib/catalog-scopes'
import { collectScriptChain, idleDownloads, scriptChainPreloads, scriptChainPreloadScript, scriptChainProblem, type BuiltChunk, type ScriptChain } from './script-chain'

const chunk = (fileName: string, imports: readonly string[] = [], extra: Partial<BuiltChunk> = {}): BuiltChunk => ({
  fileName,
  isEntry: false,
  imports,
  facadeModuleId: null,
  ...extra,
})

// The entry imports two chunks, one of which imports a third, two levels down; a dynamic import (`page`) is not in its
// static graph. Each language's catalogue is its own chunk; the en one shares a helper with the entry.
const chunks: readonly BuiltChunk[] = [
  chunk('assets/index-a.js', ['assets/react-b.js', 'assets/router-c.js'], { isEntry: true }),
  chunk('assets/react-b.js'),
  chunk('assets/router-c.js', ['assets/store-d.js']),
  chunk('assets/store-d.js', ['assets/react-b.js']),
  chunk('assets/page-e.js', ['assets/react-b.js']),
  chunk('assets/messages-ro.js', [], { facadeModuleId: '/repo/src/locales/ro/messages.po' }),
  chunk('assets/messages-en.js', ['assets/store-d.js', 'assets/po-helper-f.js'], { facadeModuleId: '/repo/src/locales/en/messages.po' }),
  chunk('assets/po-helper-f.js'),
  chunk('assets/pnrr-en.js', [], { facadeModuleId: '/repo/src/locales/en/pnrr.po' }),
]

describe('collectScriptChain', () => {
  it("lists the entry's whole static graph, every level, without the entry itself or its dynamic imports", () => {
    const chain = collectScriptChain({ chunks, base: '/' })
    expect(chain.entryGraph).toEqual(['/assets/react-b.js', '/assets/router-c.js', '/assets/store-d.js'])
  })

  it('keys each catalogue by language and name, with what it imports beyond the entry graph', () => {
    const chain = collectScriptChain({ chunks, base: '/' })
    expect(chain.catalogues).toEqual({
      'ro/messages': ['/assets/messages-ro.js'],
      'en/messages': ['/assets/messages-en.js', '/assets/po-helper-f.js'],
      'en/pnrr': ['/assets/pnrr-en.js'],
    })
  })

  it('records only the static imports of lazy route files beyond the entry, keyed by TanStack route id', () => {
    const entity = {
      ...chunk('entity.js', ['assets/index-a.js', 'panel.js'], { facadeModuleId: '/repo/src/routes/entities.$cui.lazy.tsx' }),
      dynamicImports: ['section.js'],
    }
    const routes = [
      entity,
      chunk('panel.js', ['helper.js', 'assets/store-d.js']),
      chunk('helper.js'),
      chunk('section.js', [], { facadeModuleId: '/repo/src/features/entities/section.lazy.tsx' }),
      chunk('home.js', [], { facadeModuleId: '/repo/src/routes/index.lazy.tsx' }),
      chunk('layout.js', [], { facadeModuleId: '/repo/src/routes/parlament/proiecte/$billId/route.lazy.tsx' }),
      chunk('bill.js', [], { facadeModuleId: '/repo/src/routes/parlament/proiecte/$billId/index.lazy.tsx' }),
    ]
    expect(collectScriptChain({ chunks: [...chunks, ...routes], base: '/app' }).lazyRoutes).toEqual({
      '/entities/$cui': ['/app/entity.js', '/app/panel.js', '/app/helper.js'],
      '/': ['/app/home.js'],
      '/parlament/proiecte/$billId': ['/app/layout.js'],
      '/parlament/proiecte/$billId/': ['/app/bill.js'],
    })
  })

  it('writes addresses under the build base', () => {
    expect(collectScriptChain({ chunks, base: '/app' }).entryGraph[0]).toBe('/app/assets/react-b.js')
  })

  it('refuses a relative base: its addresses would resolve against each page path', () => {
    expect(() => collectScriptChain({ chunks, base: './' })).toThrow(/absolute base/)
  })

  it('collects nothing from a bundle without an entry', () => {
    expect(collectScriptChain({ chunks: chunks.filter((c) => !c.isEntry), base: '/' })).toEqual({ entryGraph: [], catalogues: {}, lazyRoutes: {} })
  })
})

describe('scriptChainProblem', () => {
  it('requires every catalogue in each language, including all generated pieces', () => {
    const all = ['ro', 'en'].flatMap((locale) =>
      ['messages', 'admin', 'pnrr', 'proposal', ...CATALOG_PARTS].map((name) => {
        const file = ['messages', 'admin', 'pnrr', 'proposal'].includes(name) ? `${name}.po` : `parts/catalog-${name}.js`
        return chunk(`assets/${name}-${locale}.js`, [], { facadeModuleId: `/repo/src/locales/${locale}/${file}` })
      }),
    )
    const chain = collectScriptChain({ chunks: [chunks[0], ...all], base: '/' })
    expect(chain.catalogues['en/legislation']).toEqual(['/assets/legislation-en.js'])
    expect(chain.catalogues['ro/parliament']).toEqual(['/assets/parliament-ro.js'])
    expect(scriptChainProblem(chain)).toBeNull()
    for (const key of Object.keys(chain.catalogues)) {
      expect(scriptChainProblem({ ...chain, catalogues: { ...chain.catalogues, [key]: [] } })).toContain(key)
    }
  })

  it('names a missing entry graph, and a missing default catalogue (a catalogue chunk the build no longer recognises)', () => {
    expect(scriptChainProblem({ entryGraph: [], catalogues: { 'ro/messages': ['/m.js'] }, lazyRoutes: {} })).toMatch(/entry graph/)
    expect(scriptChainProblem({ entryGraph: ['/a.js'], catalogues: { 'en/messages': ['/m.js'] }, lazyRoutes: {} })).toMatch(/ro\/messages/)
  })
})

describe('scriptChainPreloads', () => {
  const chain: ScriptChain = collectScriptChain({ chunks, base: '/' })

  it('preloads the entry graph and the catalogues this page activates, in its language only', () => {
    expect(scriptChainPreloads({ chain, locale: 'ro', routeIds: [], catalogNames: ['messages'] })).toEqual([
      '/assets/react-b.js',
      '/assets/router-c.js',
      '/assets/store-d.js',
      '/assets/messages-ro.js',
    ])
    expect(scriptChainPreloads({ chain, locale: 'en', routeIds: [], catalogNames: ['messages', 'pnrr'] }).slice(3)).toEqual([
      '/assets/messages-en.js',
      '/assets/po-helper-f.js',
      '/assets/pnrr-en.js',
    ])
  })

  it('skips a catalogue the build does not have, and lists each address once', () => {
    const shared: ScriptChain = { entryGraph: ['/assets/a.js'], catalogues: { 'ro/messages': ['/assets/m.js', '/assets/a.js'] }, lazyRoutes: {} }
    expect(scriptChainPreloads({ chain: shared, locale: 'ro', routeIds: [], catalogNames: ['messages', 'admin'] })).toEqual(['/assets/a.js', '/assets/m.js'])
  })
})

/** Runs the inline script against a stand-in page, whose load and idle moment the test decides. */
function run({ idle, saveData = false, answer }: { readonly idle: readonly string[]; readonly saveData?: boolean; readonly answer?: Response }) {
  const loads: Array<() => void> = []
  const idles: Array<() => void> = []
  const fetched = vi.fn(async () => answer ?? Promise.reject(new Error('offline')))
  const script = scriptChainPreloadScript({ hrefs: ['/assets/a.js'], idle, locale: 'ro' }) ?? ''
  new Function('document', 'navigator', 'addEventListener', 'requestIdleCallback', 'fetch', script)(
    { createElement: (tag: string) => document.createElement(tag), head: document.createElement('head') },
    { connection: { saveData } },
    (_: string, listener: () => void) => loads.push(listener),
    (callback: () => void) => idles.push(callback),
    fetched,
  )
  return { fetched, load: () => loads.forEach((listener) => listener()), becomeIdle: () => idles.forEach((callback) => callback()) }
}

it('does not download the full catalogue in the background on a budget page', () => {
  const chain = collectScriptChain({ chunks, base: '/' })
  const downloads = (name: string) => idleDownloads({ chain, locale: 'ro', catalogNames: ['core', name] })
  expect(downloads('budget')).toEqual([])
  expect(downloads('proposal')).toEqual([])
  expect(downloads('landing')).toEqual(['/assets/messages-ro.js'])
})

describe('scriptChainPreloadScript', () => {
  it('is nothing when there is nothing to preload (yarn dev, tests)', () => {
    expect(scriptChainPreloadScript({ hrefs: [], locale: 'ro' })).toBeNull()
  })

  it('adds one modulepreload link per address to the head', () => {
    const script = scriptChainPreloadScript({ hrefs: ['/assets/a.js', '/assets/b.js'], locale: 'ro' })
    const head = document.createElement('head')
    new Function('document', script ?? '')({ createElement: (tag: string) => document.createElement(tag), head })
    expect([...head.querySelectorAll('link')].map((link) => [link.rel, link.getAttribute('href')])).toEqual([
      ['modulepreload', '/assets/a.js'],
      ['modulepreload', '/assets/b.js'],
    ])
  })

  it('cannot close its own script element', () => {
    expect(scriptChainPreloadScript({ hrefs: ['/assets/</script><x>.js'], idle: ['/assets/</script><y>.js'], locale: 'ro' })).not.toContain('</script>')
  })

  // Only into the browser's cache: a failed `import()` stays failed for the document, a failed download leaves nothing.
  it('downloads the files for later once the page has loaded and the browser is idle', () => {
    const { fetched, load, becomeIdle } = run({ idle: ['/assets/messages.js'] })
    expect(fetched).not.toHaveBeenCalled()
    load()
    expect(fetched).not.toHaveBeenCalled()
    becomeIdle()
    expect(fetched.mock.calls).toEqual([['/assets/messages.js', { priority: 'low' }]])
  })

  it('says in which language the files are stored, only once they are', async () => {
    for (const { answer, stored } of [
      { answer: new Response('file'), stored: 'ro' },
      { answer: new Response('gone', { status: 404 }), stored: undefined },
      { answer: new Response(null, { status: 404 }), stored: undefined },
      // The dev site forbids storing: the next page would download it all, not just its section.
      { answer: new Response('file', { headers: { 'cache-control': 'private, no-store' } }), stored: undefined },
      { answer: undefined, stored: undefined },
    ]) {
      vi.stubGlobal(FULL_CATALOGUE_STORED, undefined)
      const { load, becomeIdle } = run({ idle: ['/assets/messages.js'], answer })
      load()
      becomeIdle()
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(Reflect.get(globalThis, FULL_CATALOGUE_STORED)).toBe(stored)
    }
  })

  // An answer left unread keeps its request open: on the dev site the network never went idle.
  it('closes the download it will not keep', async () => {
    for (const init of [{ headers: { 'cache-control': 'private, no-store' } }, { status: 404 }]) {
      const cancel = vi.fn()
      const { load, becomeIdle } = run({ idle: ['/assets/messages.js'], answer: new Response(new ReadableStream({ cancel }), init) })
      load()
      becomeIdle()
      await vi.waitFor(() => expect(cancel).toHaveBeenCalled())
    }
  })

  it('downloads nothing for later when the reader saves data, or when the page has it all', () => {
    for (const { idle, saveData } of [
      { idle: ['/assets/messages.js'], saveData: true },
      { idle: [], saveData: false },
    ]) {
      const { fetched, load, becomeIdle } = run({ idle, saveData })
      load()
      becomeIdle()
      expect(fetched).not.toHaveBeenCalled()
    }
  })
})
