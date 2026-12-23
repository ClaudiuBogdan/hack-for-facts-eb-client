import { defaultCodeSplitGroupings, type CodeSplittingOptions } from '@tanstack/router-plugin'

// Hydration restores the server match. Only a navigation or preload needs the loader in the browser.
// The client-only editors run theirs on first entry. Splitting the chart loader would also turn the
// store it assigns (shared with onEnter) into a read-only import.
export function routeSplitGroups({ routeId }: { readonly routeId: string }): NonNullable<CodeSplittingOptions['defaultBehavior']> {
  if (routeId === '/charts/$chartId' || routeId === '/maps/editor/$mapId') return defaultCodeSplitGroupings
  return [...defaultCodeSplitGroupings, ['loader']]
}

/**
 * Start emits loader: lazyFn(importer, 'loader'). Unlike lazyRouteComponent, lazyFn
 * has no preload handle. Expose that same import without invoking the data loader.
 */
export function preloadableRouteLoaders(): import('vite').Plugin {
  return {
    name: 'preloadable-route-loaders',
    enforce: 'post',
    applyToEnvironment: (environment) => environment.name === 'client',
    transform(code, id) {
      // Route files only: in dev, React's refresh code writes a split file's own address into it.
      if (!id.includes('/src/routes/') || id.includes('tsr-split=') || !code.includes('?tsr-split=loader')) return
      const result = code.replace(/\blazyFn\(([\w$]+),\s*['"]loader['"]\)/u, 'Object.assign($&, { preload: $1 })')
      if (result === code) this.error(`Unrecognised TanStack loader split in ${id}`)
      return { code: result, map: null }
    },
  }
}
