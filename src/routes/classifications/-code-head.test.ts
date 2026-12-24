import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
}))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => true }))
vi.mock('@/lib/ssr/page-response', () => ({ readRequestOrigin: async () => 'https://transparenta.eu' }))
vi.mock('@/lib/api/labels', () => ({ getAllFunctionalClassifications: async () => [], getAllEconomicClassifications: async () => [] }))

type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
type Options = {
  readonly loader: (context: { readonly params: { readonly code: string }; readonly context: { readonly locale: 'ro' | 'en'; readonly queryClient: QueryClient } }) => Promise<unknown>
  readonly head: (context: { readonly loaderData?: unknown; readonly match: { readonly context: { readonly locale: 'ro' | 'en' } } }) => Head
}

/** A classification code's server render names the code (GSC-001 A1): the loader reads it, the head writes it. */
describe('/classifications/*/$code on the server', () => {
  for (const [kind, load, code, name] of [
    ['functional', () => import('./functional/$code'), '70', 'Locuințe, servicii și dezvoltare publică'],
    ['economic', () => import('./economic/$code'), '10', 'Cheltuieli de personal'],
  ] as const) {
    it(`names the ${kind} code ${code} and points its canonical at it`, async () => {
      const { Route } = await load()
      const options = (Route as unknown as { options: Options }).options
      const loaderData = await options.loader({ params: { code: `${code}.00` }, context: { locale: 'ro', queryClient: new QueryClient() } })
      const head = options.head({ loaderData, match: { context: { locale: 'ro' } } })
      expect(head.meta?.find((tag) => 'title' in tag)?.title).toContain(`${code} ${name}`)
      expect(head.links).toContainEqual({ rel: 'canonical', href: `https://transparenta.eu/classifications/${kind}/${code}` })
    })
  }
})
