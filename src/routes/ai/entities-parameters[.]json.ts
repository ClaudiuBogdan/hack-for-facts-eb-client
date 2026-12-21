import { createFileRoute } from '@tanstack/react-router'

/**
 * `/ai/entities-parameters.json`: the search parameters `/entities/$cui`
 * accepts, as JSON Schema, generated from the route's own `entitySearchSchema`
 * on each request. The static copy it replaces had drifted (34 accepted keys
 * missing, years capped at 2025: QA SEO-024); this one cannot. Linked from
 * `/llms.txt` and from the entity page's markdown.
 */
async function respond(): Promise<Response> {
  const [{ z }, { entitySearchSchema }] = await Promise.all([import('zod'), import('@/components/entities/validation')])
  const schema = z.toJSONSchema(entitySearchSchema.schema(), { io: 'input', unrepresentable: 'any' })
  const body = {
    ...schema,
    title: 'Entity page parameters (/entities/{cui})',
    description:
      'Query parameters accepted by https://transparenta.eu/entities/{cui}, generated from the route schema. All are optional; with none, the page shows its default year. Any parameter other than lang makes the page a view-state variant (noindex). For the budget view, request Markdown with Accept: text/markdown or /entities/{cui}.md. Other views return HTML on negotiation and 404 for explicit .md requests.',
  }
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/schema+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Content-Signal': 'search=yes, ai-input=yes, ai-train=no',
    },
  })
}

export const Route = createFileRoute('/ai/entities-parameters.json')({
  server: {
    handlers: {
      GET: () => respond(),
      HEAD: async () => {
        const response = await respond()
        return new Response(null, { status: response.status, headers: response.headers })
      },
    },
  },
})
