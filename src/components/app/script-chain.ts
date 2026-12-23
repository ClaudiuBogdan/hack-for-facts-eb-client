// Relative, not `@/`: `config/script-chain-plugin.ts` loads this module into the Vite config, where aliases don't resolve.
import { CATALOG_PARTS, FULL_CATALOGUE_STORED } from '../../lib/catalog-scopes'
import { serializeForInlineScript } from '../../lib/inline-script-json'

/**
 * The scripts every page waits for before it hydrates, preloaded together once the stylesheet is in.
 *
 * Before, they loaded in three waves, one after another: the entry, then the chunks it imports (found only once
 * the entry had arrived), then the catalogue (a dynamic import the entry starts only once those chunks have run).
 * On a slow phone link they ended at about 10.5 s. The head cannot simply preload them: preloads there start with
 * the stylesheet, the one render-blocking request, and first paint waited about 7 s (2026-10-27 audit, PERF-002;
 * see `head-preloads.ts`). So the server writes one inline script at the end of the body. A parser-inserted script
 * runs only once the stylesheets before it are in, so the preloads start right after the stylesheet, never with it.
 * Measured on prod's files (Slow 4G, CPU 4×): the page answers clicks about 2 s sooner on every page type, with
 * first paint unchanged. See the design note of 11 Dec 2026 (client-script-chain-20261211).
 *
 * The client build records the entry's static graph, catalogues by language and name, and lazy components by
 * route id. The server selects the browser's catalogues and the matched routes. Only static imports follow each
 * chunk, so later dynamic imports such as the entity page's sections stay lazy.
 */

/** What the client build hands the server: addresses under the build's base. */
export interface ScriptChain {
  /** Every chunk the entry imports statically, at any depth, in breadth-first order; not the entry itself. */
  readonly entryGraph: readonly string[]
  /** Each catalogue chunk and what it imports beyond the entry graph, by `<language>/<catalogue>` (`ro/messages`). */
  readonly catalogues: Readonly<Record<string, readonly string[]>>
  /** Matched by route id, including layout routes and the trailing slash on index routes. */
  readonly lazyRoutes: Readonly<Record<string, readonly string[]>>
}

export const EMPTY_SCRIPT_CHAIN: ScriptChain = { entryGraph: [], catalogues: {}, lazyRoutes: {} }

/** The part of a bundler output chunk this reads. */
export interface BuiltChunk {
  readonly fileName: string
  readonly isEntry: boolean
  readonly imports: readonly string[]
  readonly facadeModuleId: string | null
}

const CATALOGUE_MODULE = /\/locales\/([^/]+)\/(?:parts\/catalog-([^/.]+)\.js|([^/.]+)\.po)$/
const LAZY_ROUTE_MODULE = /\/src\/routes(\/.+)\.lazy\.tsx$/

/** The static graph under `from` (breadth first), without `from` and without `known`. */
function staticGraph(from: BuiltChunk, byName: ReadonlyMap<string, BuiltChunk>, known: ReadonlySet<string>): string[] {
  const seen = new Set<string>([from.fileName])
  const order: string[] = []
  const queue: BuiltChunk[] = [from]
  for (let next = queue.shift(); next; next = queue.shift()) {
    for (const name of next.imports) {
      if (seen.has(name) || known.has(name)) continue
      seen.add(name)
      order.push(name)
      const imported = byName.get(name)
      if (imported) queue.push(imported)
    }
  }
  return order
}

/** The chain of a client bundle: run at build time, on the bundle's chunks. */
export function collectScriptChain({ chunks, base }: { readonly chunks: readonly BuiltChunk[]; readonly base: string }): ScriptChain {
  // A relative base (`./`) would resolve each address against the page's own path.
  if (!/^(\/|https?:\/\/)/.test(base)) throw new Error(`script-chain: needs an absolute base, got "${base}"`)
  const entry = chunks.find((chunk) => chunk.isEntry)
  if (!entry) return EMPTY_SCRIPT_CHAIN
  const prefix = base.endsWith('/') ? base : `${base}/`
  const address = (fileName: string) => `${prefix}${fileName}`
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]))
  const entryNames = staticGraph(entry, byName, new Set())
  const inEntry = new Set([entry.fileName, ...entryNames])
  const graph = (chunk: BuiltChunk) => [chunk.fileName, ...staticGraph(chunk, byName, inEntry)].map(address)
  const catalogues: Record<string, readonly string[]> = {}
  const lazyRoutes: Record<string, readonly string[]> = {}
  for (const chunk of chunks) {
    if (!chunk.facadeModuleId || inEntry.has(chunk.fileName)) continue
    const id = chunk.facadeModuleId.replace(/\\/g, '/')
    const catalogue = id.match(CATALOGUE_MODULE)
    if (catalogue) catalogues[`${catalogue[1]}/${catalogue[2] ?? catalogue[3]}`] = graph(chunk)
    const route = id.match(LAZY_ROUTE_MODULE)?.[1]
    if (route) {
      // TanStack file routes use both dots and directories. A layout owns the parent id, its index adds '/'.
      const routeId = route
        .replace(/\./g, '/')
        .replace(/\/route$/, '')
        .replace(/\/index$/, '/')
      lazyRoutes[routeId] = graph(chunk)
    }
  }
  return { entryGraph: entryNames.map(address), catalogues, lazyRoutes }
}

/** Every address must be able to preload its entire catalogue set in either language. */
export function scriptChainProblem(chain: ScriptChain): string | null {
  if (chain.entryGraph.length === 0) return 'no entry graph recorded; the client environment must build before the server'
  for (const locale of ['ro', 'en']) {
    for (const name of ['messages', 'admin', 'pnrr', 'proposal', ...CATALOG_PARTS]) {
      const key = `${locale}/${name}`
      if (!chain.catalogues[key]?.length) return `no ${key} catalogue chunk found in the client build`
    }
  }
  return null
}

/** Entry graph, active catalogues, then matched routes from root to leaf, each address once. */
export function scriptChainPreloads({
  chain,
  locale,
  catalogNames,
  routeIds,
}: {
  readonly chain: ScriptChain
  readonly locale: string
  readonly catalogNames: readonly string[]
  readonly routeIds: readonly string[]
}): readonly string[] {
  const catalogueAddresses = catalogNames.flatMap((name) => chain.catalogues[`${locale}/${name}`] ?? [])
  const routeAddresses = routeIds.flatMap((id) => chain.lazyRoutes[id] ?? [])
  return [...new Set([...chain.entryGraph, ...catalogueAddresses, ...routeAddresses])]
}

/** For a page that loads only its section's catalogue: the full one, so the next page waits for no texts of its own. */
export function idleDownloads({
  chain,
  locale,
  catalogNames,
}: {
  readonly chain: ScriptChain
  readonly locale: string
  readonly catalogNames: readonly string[]
}): readonly string[] {
  // Budget readers can move between years, comparisons and the proposal with just the shared shell
  // and these two page catalogues. Let navigation elsewhere request the rest of the site on demand.
  if (catalogNames.includes('budget') || catalogNames.includes('proposal')) return []
  return catalogNames.includes('messages') ? [] : (chain.catalogues[`${locale}/messages`] ?? [])
}

/**
 * The inline script that adds the preloads, or nothing when there are none (`yarn dev`, tests). The `idle` files
 * only go into the browser's cache, after the load and once it is idle (Safari has no idle callback). Not imported:
 * a failed import stays failed for the document, and the next page would need a reload. Where the server forbids
 * storing them, as the dev site does, they do not count as stored.
 */
export function scriptChainPreloadScript({
  hrefs,
  idle = [],
  locale,
}: {
  readonly hrefs: readonly string[]
  readonly idle?: readonly string[]
  readonly locale: 'ro' | 'en'
}): string | null {
  if (hrefs.length === 0) return null
  const preloads = `for(const h of ${serializeForInlineScript(hrefs)}){const l=document.createElement('link');l.rel='modulepreload';l.href=h;document.head.appendChild(l)}`
  if (idle.length === 0) return preloads
  const download = `()=>Promise.all(${serializeForInlineScript(idle)}.map(h=>fetch(h,{priority:'low'}).then(r=>r.ok&&!/no-store/.test(r.headers.get('cache-control'))?r.arrayBuffer():(r.body?.cancel(),Promise.reject())))).then(()=>{globalThis.${FULL_CATALOGUE_STORED}='${locale}'},()=>{})`
  return `${preloads};navigator.connection?.saveData||addEventListener('load',()=>{const d=${download};typeof requestIdleCallback=='function'?requestIdleCallback(d):setTimeout(d,4000)})`
}
