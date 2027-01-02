import { describe, expect, it, vi } from 'vitest'
import { entitySearchSchema } from '@/components/entities/validation'
import { defaultYearRange } from '@/schemas/chart-defaults'

vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }))

type Handlers = { server: { handlers: { GET: () => Promise<Response>; HEAD: () => Promise<Response> } } }

describe('/ai/entities-parameters.json', () => {
  it('describes exactly the parameters the entity route accepts, with the current year range', async () => {
    const { Route } = (await import('./entities-parameters[.]json')) as unknown as { Route: Handlers }
    const response = await Route.server.handlers.GET()
    const body = (await response.json()) as { properties: Record<string, { maximum?: number; minimum?: number }>; title: string }

    expect(response.headers.get('content-type')).toBe('application/schema+json; charset=utf-8')
    expect(Object.keys(body.properties).sort()).toEqual(Object.keys(entitySearchSchema.schema().shape).sort())
    expect(body.properties.year).toMatchObject({ minimum: defaultYearRange.start, maximum: defaultYearRange.end })
    expect(body.properties.normalization).toMatchObject({ description: expect.stringContaining('percent_gdp redirects to total') })
    expect(body.properties.currency).toMatchObject({ description: expect.stringContaining('preserved') })
    expect(body.properties.inflation_adjusted).toMatchObject({ description: expect.not.stringContaining('Ignored') })
    expect(body.title).toBe('Entity page parameters (/entities/{cui})')
  })

  it('gives an example of the reports that the address accepts', async () => {
    const { Route } = (await import('./entities-parameters[.]json')) as unknown as { Route: Handlers }
    const body = (await (await Route.server.handlers.GET()).json()) as { properties: Record<string, { description?: string }> }
    const example = /Example: \?report_type=(\S+)$/u.exec(body.properties.report_type?.description ?? '')?.[1]

    expect(example).toBeDefined()
    expect(entitySearchSchema.parse({ report_type: example }).report_type).toBe(example)
  })

  it('answers HEAD with the headers and no body', async () => {
    const { Route } = (await import('./entities-parameters[.]json')) as unknown as { Route: Handlers }
    const response = await Route.server.handlers.HEAD()

    expect(response.status).toBe(200)
    expect(await response.text()).toBe('')
  })
})
