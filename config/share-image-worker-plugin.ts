import { build } from 'esbuild'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

/** Nitro can move/merge server chunks. Embed an independent Node entry at build time. */
export function shareImageWorkerPlugin(): Plugin {
  const name = 'virtual:share-image-worker'
  return {
    name: 'share-image-worker',
    resolveId(id) { return id === name ? '\0' + name : null },
    async load(id) {
      if (id !== '\0' + name) return null
      const result = await build({
        entryPoints: [resolve('src/server/share-images/worker.ts')],
        platform: 'node', target: 'node24', format: 'cjs',
        jsx: 'automatic', bundle: true, packages: 'external',
        // Workers only call template.render. Keep the adapters' deferred API imports out of the CPU bundle.
        external: ['./existing/*-data'], write: false, metafile: true,
      })
      for (const file of Object.keys(result.metafile.inputs)) this.addWatchFile(resolve(file))
      return 'export default ' + JSON.stringify(result.outputFiles[0].text)
    },
  }
}
