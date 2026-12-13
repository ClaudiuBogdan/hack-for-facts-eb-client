import { rootRouteId, type Manifest, type RouterManagedTag } from '@tanstack/react-router'

/**
 * The root route's chunk preloads the head leaves out: every one but the
 * client entry's own.
 *
 * The build lists the entry and every chunk it imports statically (about
 * 135) as root preloads, and TanStack writes them all into every page's head.
 * They start together with the stylesheet, the only render-blocking request,
 * and on a slow link they leave it a small share: first paint waited ≈7 s on
 * the mobile profile. Without them the stylesheet goes first (2026-10-27
 * audit, PERF-002); the same chunks are preloaded at the end of the body once
 * the stylesheet is in (`script-chain.ts`).
 */
export function getDeferredRootPreloads(manifest: Manifest | undefined): ReadonlySet<string> {
  const root = manifest?.routes[rootRouteId]
  if (!root?.preloads?.length) return new Set()
  const entrySources = new Set<unknown>((root.scripts ?? []).map((script) => script.attrs?.src))
  const deferred = new Set<string>()
  for (const preload of root.preloads) {
    const href = typeof preload === 'string' ? preload : preload.href
    if (!entrySources.has(href)) deferred.add(href)
  }
  return deferred
}

function isScriptPreload(tag: RouterManagedTag): boolean {
  if (tag.tag !== 'link') return false
  const rel = tag.attrs?.rel
  return rel === 'modulepreload' || (rel === 'preload' && tag.attrs?.as === 'script')
}

/** Skip the root graph and the matched loader (named in vite.config.ts). Hydration restores its result.
 * An intent preload, navigation or explicit retry still imports it through the router. */
export function withoutDeferredPreloads({
  tags,
  deferred,
}: {
  readonly tags: readonly RouterManagedTag[]
  readonly deferred: ReadonlySet<string>
}): RouterManagedTag[] {
  return tags.filter((tag) => {
    if (!isScriptPreload(tag)) return true
    const href = String(tag.attrs?.href)
    return !deferred.has(href) && !href.includes('/assets/route-loader-')
  })
}
