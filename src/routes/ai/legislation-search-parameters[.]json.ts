import { createFileRoute } from '@tanstack/react-router'

/**
 * `/legislation/search`'s URL parameters as JSON Schema, generated from the route's own schema so they cannot drift
 * (contract C10), with each filter's values from the page's own lists (`search-filters.ts`, `legal-domains.ts`).
 */
async function respond(): Promise<Response> {
  const [{ z }, { legalFinderSearchSchema }, { SEARCH_CATEGORIES, SEARCH_STATUSES, SEARCH_TYPES }, { LEGAL_DOMAIN_SLUGS }] = await Promise.all([
    import('zod'),
    import('@/schemas/legal-search'),
    import('@/features/legal/lib/search-filters'),
    import('@/features/legal/lib/legal-domains'),
  ])
  const schema = z.toJSONSchema(legalFinderSearchSchema.schema(), { io: 'input', unrepresentable: 'any' }) as { readonly properties?: Readonly<Record<string, object>> }
  const list = (values: readonly string[]) => values.join(', ')
  const described: Readonly<Record<string, string>> = {
    q: 'What to look for: an act by its number (Legea 98/2016, OUG 57/2019), by its name (Codul civil), or words of its text. With no q and at least one filter, the page lists the matching acts by citations.',
    stare: `One status: ${list(SEARCH_STATUSES)}. It goes before historical=true. With neither, repealed and out-of-force acts are left out, unless q is exactly one citation with no other filter.`,
    historical: 'true: every status, repealed acts included.',
    tip: `Act types, comma-separated: ${list(SEARCH_TYPES)}.`,
    an: 'The act’s year: 2015, a range 2015-2020, from a year 2015-, or until a year -2010.',
    domeniu: `Domains, comma-separated (from the acts’ AI summaries): ${list(LEGAL_DOMAIN_SLUGS)}.`,
    categorie: `Document categories, comma-separated (from the acts’ AI summaries, a different list from tip): ${list(SEARCH_CATEGORIES)}.`,
    sanctiuni: 'true: only acts whose summary says they set penalties.',
  }
  const properties = Object.fromEntries(Object.entries(schema.properties ?? {}).map(([key, value]) => [key, described[key] ? { ...value, description: described[key] } : value]))
  const body = {
    ...schema,
    properties: { ...properties, lang: { type: 'string', enum: ['ro', 'en'], description: 'The page’s language; Romanian when absent. The acts themselves stay in Romanian.' } },
    title: 'Legislation search parameters (/legislation/search)',
    description:
      'Query parameters accepted by https://transparenta.eu/legislation/search, generated from the route schema. All are optional; with none, the page is the empty finder. Any parameter other than lang makes the page a view-state variant (noindex). Results are read in the browser, where the page’s WebMCP tools search_legislation and get_legislation_results set and read them (https://transparenta.eu/api-guide.md#browser-tools). An act is at /legislation/acts/{actId}.',
  }
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/schema+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      'Content-Signal': 'search=yes, ai-input=yes, ai-train=no',
    },
  })
}

export const Route = createFileRoute('/ai/legislation-search-parameters.json')({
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
