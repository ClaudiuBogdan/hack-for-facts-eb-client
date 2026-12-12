import { defaultCodeSplitGroupings, type CodeSplittingOptions } from '@tanstack/router-plugin'

// Hydration restores the server match. Only a navigation or preload needs the loader in the browser.
// The client-only editors run theirs on first entry. Splitting the chart loader would also turn the
// store it assigns (shared with onEnter) into a read-only import.
export function routeSplitGroups({ routeId }: { readonly routeId: string }): NonNullable<CodeSplittingOptions['defaultBehavior']> {
  if (routeId === '/charts/$chartId' || routeId === '/maps/editor/$mapId') return defaultCodeSplitGroupings
  return [...defaultCodeSplitGroupings, ['loader']]
}
