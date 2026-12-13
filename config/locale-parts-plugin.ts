import type { Plugin } from 'vite'
import { generateLocaleParts } from '../scripts/locale-parts'

/** One generation for the client and SSR builds. Refresh the same files on PO edits in dev. */
export function createLocalePartsPlugin() {
  let ready: Promise<void> | undefined
  return {
    name: 'locale-parts',
    sharedDuringBuild: true,
    buildStart() {
      return (ready ??= generateLocaleParts())
    },
    async handleHotUpdate({ file }: { readonly file: string }) {
      if (file.endsWith('.po')) await generateLocaleParts()
    },
  } satisfies Plugin
}
