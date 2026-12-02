import { describe, expect, it, vi } from 'vitest'
import { privateCompanySearchSchema } from '@/schemas/private-company-profile-search'

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }))

type Handlers = { server: { handlers: { GET: () => Promise<Response>; HEAD: () => Promise<Response> } } }

describe('/ai/companies-parameters.json', () => {
  it('describes exactly the parameters the company profile accepts', async () => {
    const { Route } = (await import('./companies-parameters[.]json')) as unknown as { Route: Handlers }
    const response = await Route.server.handlers.GET()
    const body = (await response.json()) as { properties: Record<string, { enum?: readonly string[] }>; title: string; description: string }

    expect(response.headers.get('content-type')).toBe('application/schema+json; charset=utf-8')
    // The route's own keys, plus the site's language key (CSEO-018), which every page reads.
    expect(Object.keys(body.properties).sort()).toEqual([...Object.keys(privateCompanySearchSchema.schema().shape), 'lang'].sort())
    expect(body.properties.plati?.enum).toEqual(['contracte', 'achizitii-directe'])
    expect(body.properties.lang?.enum).toEqual(['ro', 'en'])
    expect(body.properties).not.toHaveProperty('masura')
    expect(body.title).toBe('Company profile parameters (/companies/{cui})')
    // Only plati makes a view-state variant: lang and other keys keep the page indexed.
    expect(body.description).toMatch(/plati[^.]*noindex/u)
    expect(body.description).not.toMatch(/Any parameter other than lang/u)
  })

  it('answers HEAD with the headers and no body', async () => {
    const { Route } = (await import('./companies-parameters[.]json')) as unknown as { Route: Handlers }
    const response = await Route.server.handlers.HEAD()

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('')
  })
})
