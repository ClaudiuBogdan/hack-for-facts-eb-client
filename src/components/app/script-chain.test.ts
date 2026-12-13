import { describe, expect, it } from 'vitest'
import { CATALOG_PARTS } from '../../lib/catalog-scopes'
import { collectScriptChain, scriptChainPreloads, scriptChainPreloadScript, scriptChainProblem, type BuiltChunk, type ScriptChain } from './script-chain'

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
      ['messages', 'admin', 'pnrr', ...CATALOG_PARTS].map((name) => {
        const file = ['messages', 'admin', 'pnrr'].includes(name) ? `${name}.po` : `parts/catalog-${name}.js`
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

describe('scriptChainPreloadScript', () => {
  it('is nothing when there is nothing to preload (yarn dev, tests)', () => {
    expect(scriptChainPreloadScript({ hrefs: [] })).toBeNull()
  })

  it('adds one modulepreload link per address to the head', () => {
    const script = scriptChainPreloadScript({ hrefs: ['/assets/a.js', '/assets/b.js'] })
    const head = document.createElement('head')
    new Function('document', script ?? '')({ createElement: (tag: string) => document.createElement(tag), head })
    expect([...head.querySelectorAll('link')].map((link) => [link.rel, link.getAttribute('href')])).toEqual([
      ['modulepreload', '/assets/a.js'],
      ['modulepreload', '/assets/b.js'],
    ])
  })

  it('cannot close its own script element', () => {
    expect(scriptChainPreloadScript({ hrefs: ['/assets/</script><x>.js'] })).not.toContain('</script>')
  })
})
