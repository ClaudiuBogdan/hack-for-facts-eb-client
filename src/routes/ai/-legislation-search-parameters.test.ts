import { describe, expect, it, vi } from 'vitest'
import { legalFinderSearchSchema } from '@/schemas/legal-search'
import { SEARCH_CATEGORIES, SEARCH_STATUSES, SEARCH_TYPES } from '@/features/legal/lib/search-filters'
import { LEGAL_DOMAIN_SLUGS } from '@/features/legal/lib/legal-domains'

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }))

type Handlers = { server: { handlers: { GET: () => Promise<Response>; HEAD: () => Promise<Response> } } }
type Body = { properties: Record<string, { enum?: readonly string[]; description?: string }>; title: string; description: string }

const load = async () => ((await import('./legislation-search-parameters[.]json')) as unknown as { Route: Handlers }).Route

/** The legislation finder's URL parameters for agents (contract C10): generated from the route's schema, with the filters' vocabularies. */
describe('/ai/legislation-search-parameters.json', () => {
  it('describes exactly the parameters the finder accepts, plus the site language', async () => {
    const response = await (await load()).server.handlers.GET()
    const body = (await response.json()) as Body
    expect(response.headers.get('content-type')).toBe('application/schema+json; charset=utf-8')
    expect(response.headers.get('content-signal')).toBe('search=yes, ai-input=yes, ai-train=no')
    expect(Object.keys(body.properties).sort()).toEqual([...Object.keys(legalFinderSearchSchema.schema().shape), 'lang'].sort())
    expect(body.properties.lang?.enum).toEqual(['ro', 'en'])
    expect(body.title).toBe('Legislation search parameters (/legislation/search)')
  })

  it('names every value the filters take, from the page\'s own lists, so the file cannot drift from the page', async () => {
    const body = (await (await (await load()).server.handlers.GET()).json()) as Body
    for (const value of [...SEARCH_STATUSES, ...SEARCH_TYPES, ...SEARCH_CATEGORIES, ...LEGAL_DOMAIN_SLUGS]) {
      expect(JSON.stringify(body.properties)).toContain(value)
    }
    expect(body.properties.an?.description).toMatch(/2015-2020/u)
    // A search with a term or a filter is a view of the page: kept out of the index (D1).
    expect(body.description).toMatch(/noindex/u)
  })

  it('answers HEAD with the headers and no body', async () => {
    const response = await (await load()).server.handlers.HEAD()
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('')
  })
})
