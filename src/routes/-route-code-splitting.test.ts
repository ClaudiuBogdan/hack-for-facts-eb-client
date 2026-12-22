import { describe, expect, it, vi } from 'vitest'
import { preloadableRouteLoaders } from '../../config/route-code-splitting'

const file = '/app/src/routes/companies.$cui.tsx'
const routeFile = `const $$splitLoaderImporter = () => import('${file}?tsr-split=loader')
export const Route = createFileRoute('/companies/$cui')({ loader: lazyFn($$splitLoaderImporter, 'loader') })`

function transform(code: string, id: string) {
  const plugin = preloadableRouteLoaders()
  const error = vi.fn((message: string) => {
    throw new Error(message)
  })
  return (plugin.transform as unknown as (this: { error: typeof error }, code: string, id: string) => { code: string } | undefined).call({ error }, code, id)
}

describe('preloadableRouteLoaders', () => {
  it('gives the route file’s loader the preload handle a component has', () => {
    expect(transform(routeFile, file)?.code).toContain("loader: Object.assign(lazyFn($$splitLoaderImporter, 'loader'), { preload: $$splitLoaderImporter })")
  })

  it('stops the build when the loader split has another shape', () => {
    expect(() => transform(routeFile.replace('lazyFn', 'somethingElse'), file)).toThrow(/Unrecognised TanStack loader split/)
  })

  // The dev server's refresh code writes a split file's own address into it.
  it('leaves a split file alone, though it names its own address', () => {
    const split = `const loader = () => 1\nimport.meta.hot.accept('${file}?tsr-split=loader')\nexport { loader }`
    for (const part of ['loader', 'component', 'component---errorComponent']) expect(transform(split, `${file}?tsr-split=${part}`)).toBeUndefined()
  })
})
