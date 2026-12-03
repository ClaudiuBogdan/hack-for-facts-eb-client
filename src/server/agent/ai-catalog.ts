import { defineHandler } from 'nitro'

const catalog = {
  specVersion: '1.0',
  host: {
    displayName: 'Transparenta.eu',
    identifier: 'https://transparenta.eu/',
  },
  entries: [
    {
      identifier: 'urn:air:transparenta.eu:server:mcp',
      displayName: 'Transparenta.eu MCP',
      type: 'application/mcp-server-card+json',
      url: 'https://transparenta.eu/.well-known/mcp/server-card.json',
      representativeQueries: [
        "Compare Bucharest's reported spending in 2023 and 2024.",
        'Find public procurement notices for a Romanian municipality.',
        'Look up a Romanian public institution by its name or fiscal code.',
      ],
    },
  ],
}

export default defineHandler(() =>
  Response.json(catalog, {
    headers: { 'access-control-allow-origin': '*' },
  }),
)
