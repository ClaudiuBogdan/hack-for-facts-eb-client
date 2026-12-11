// Relative, not `@/`: `config/script-chain-plugin.ts` loads this module into the Vite config, where aliases don't resolve.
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
 * The client build records what to preload (`config/script-chain-plugin.ts`): the entry's whole static graph, and
 * each catalogue chunk by language and name. A page adds the catalogues the browser will import for it: the
 * language of its address, and the catalogue set of its path, by the same functions the browser uses.
 */

/** What the client build hands the server: addresses under the build's base. */
export interface ScriptChain {
  /** Every chunk the entry imports statically, at any depth, in breadth-first order; not the entry itself. */
  readonly entryGraph: readonly string[]
  /** Each catalogue chunk and what it imports beyond the entry graph, by `<language>/<catalogue>` (`ro/messages`). */
  readonly catalogues: Readonly<Record<string, readonly string[]>>
}

export const EMPTY_SCRIPT_CHAIN: ScriptChain = { entryGraph: [], catalogues: {} }

/** The part of a bundler output chunk this reads. */
export interface BuiltChunk {
  readonly fileName: string
  readonly isEntry: boolean
  readonly imports: readonly string[]
  readonly facadeModuleId: string | null
}

const CATALOGUE_MODULE = /\/locales\/([^/]+)\/([^/.]+)\.po$/

/** The static graph under `from` (breadth first), without `from` and without `known`. */
function staticGraph(from: BuiltChunk, byName: ReadonlyMap<string, BuiltChunk>, known: ReadonlySet<string>): string[] {
  const seen = new Set<string>([from.fileName])
  const order: string[] = []
  const queue: BuiltChunk[] = [from]
  for (let next = queue.shift(); next; next = queue.shift()) {
    for (const name of next.imports) {
      if (seen.has(name)) continue
      seen.add(name)
      if (!known.has(name)) order.push(name)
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
  const catalogues: Record<string, readonly string[]> = {}
  for (const chunk of chunks) {
    const match = chunk.facadeModuleId?.replace(/\\/g, '/').match(CATALOGUE_MODULE)
    if (!match) continue
    catalogues[`${match[1]}/${match[2]}`] = [chunk.fileName, ...staticGraph(chunk, byName, inEntry)].map(address)
  }
  return { entryGraph: entryNames.map(address), catalogues }
}

/**
 * What is wrong with a server build's chain, or null. Without an entry graph nothing is preloaded; without the
 * default catalogue (a catalogue chunk the build no longer recognises) the page loses the catalogue's part. Either
 * would pass every check and lose the gain silently, so the build fails instead.
 */
export function scriptChainProblem(chain: ScriptChain): string | null {
  if (chain.entryGraph.length === 0) return 'no entry graph recorded; the client environment must build before the server'
  if (!chain.catalogues['ro/messages']) return 'no ro/messages catalogue chunk found in the client build'
  return null
}

/** What a page preloads: the entry graph, then the catalogues its language and path activate, each address once. */
export function scriptChainPreloads({
  chain,
  locale,
  catalogNames,
}: {
  readonly chain: ScriptChain
  readonly locale: string
  readonly catalogNames: readonly string[]
}): readonly string[] {
  const catalogueAddresses = catalogNames.flatMap((name) => chain.catalogues[`${locale}/${name}`] ?? [])
  return [...new Set([...chain.entryGraph, ...catalogueAddresses])]
}

/** The inline script that adds the preloads, or nothing when there are none (`yarn dev`, tests). */
export function scriptChainPreloadScript({ hrefs }: { readonly hrefs: readonly string[] }): string | null {
  if (hrefs.length === 0) return null
  const list = serializeForInlineScript(hrefs)
  return `for(const h of ${list}){const l=document.createElement('link');l.rel='modulepreload';l.href=h;document.head.appendChild(l)}`
}
