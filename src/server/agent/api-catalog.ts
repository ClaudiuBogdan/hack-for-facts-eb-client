import { defineHandler } from 'nitro'

const catalogUrl = 'https://transparenta.eu/.well-known/api-catalog'
const mcpUrl = 'https://transparenta.eu/mcp'
const sitemapUrl = 'https://api.transparenta.eu/api/v1/sitemap'
const graphqlUrl = 'https://api.transparenta.eu/api/v1/graphql'
const docsUrl = 'https://transparenta.eu/api-guide.md'

const catalog = {
  linkset: [
    {
      anchor: catalogUrl,
      item: [
        { href: mcpUrl, title: 'Transparenta.eu MCP' },
        { href: sitemapUrl, title: 'Public sitemap API' },
        { href: graphqlUrl, title: 'Public GraphQL API' },
      ],
    },
    {
      anchor: mcpUrl,
      'service-desc': [{ href: 'https://transparenta.eu/.well-known/mcp/server-card.json', type: 'application/json' }],
      'service-doc': [{ href: 'https://transparenta.eu/connect/mcp', type: 'text/html' }],
    },
    {
      anchor: sitemapUrl,
      'service-desc': [{ href: 'https://transparenta.eu/ai/openapi.json', type: 'application/json' }],
      'service-doc': [{ href: docsUrl, type: 'text/markdown' }],
      status: [{ href: 'https://api.transparenta.eu/api/v1/ready' }],
    },
    {
      anchor: graphqlUrl,
      'service-doc': [{ href: docsUrl, type: 'text/markdown' }],
    },
  ],
}

export default defineHandler(() =>
  Response.json(catalog, {
    headers: {
      'content-type': 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
      'access-control-allow-origin': '*',
    },
  }),
)
