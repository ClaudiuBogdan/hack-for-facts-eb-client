import { createFileRoute } from '@tanstack/react-router'

/**
 * `/companies/{cui}`'s URL parameters as JSON Schema, generated from the route's own schema so they cannot drift
 * (contract C10, CSEO-018).
 */
async function respond(): Promise<Response> {
  const [{ z }, { privateCompanySearchSchema }] = await Promise.all([import('zod'), import('@/schemas/private-company-profile-search')])
  const schema = z.toJSONSchema(privateCompanySearchSchema.schema(), { io: 'input', unrepresentable: 'any' }) as { readonly properties?: Readonly<Record<string, unknown>> }
  const body = {
    ...schema,
    // The site's language key, read by every page (the root route), not by this route's own schema (CSEO-018).
    properties: { ...schema.properties, lang: { type: 'string', enum: ['ro', 'en'], description: 'The page’s language; Romanian when absent.' } },
    title: 'Company profile parameters (/companies/{cui})',
    description:
      'Query parameters accepted by https://transparenta.eu/companies/{cui}, generated from the route schema. All are optional; with none, the page shows the company. plati picks the public-money records listed: contracte (contract awards) or achizitii-directe (direct purchases); any plati makes the page a view-state variant (noindex). lang picks the language and keeps the page indexed. Ask for markdown with Accept: text/markdown or the .md address (/companies/{cui}.md); a company that is not an eligible legal person (a person trading under their own name among them) has no markdown and is not indexed.',
  }
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/schema+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Content-Signal': 'search=yes, ai-input=yes, ai-train=no',
    },
  })
}

export const Route = createFileRoute('/ai/companies-parameters.json')({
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
