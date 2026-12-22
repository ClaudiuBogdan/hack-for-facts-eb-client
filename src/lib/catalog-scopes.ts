// Shared by the runtime, the parts generator and the build's preload check.
// Keep each scope stable: browser activation compares the arrays by identity.
export const SPLIT_SCOPES = [
  { pattern: /^\/legislation\/acts\/[^/]+\/?$/u, scope: ['core', 'legislation'] },
  { pattern: /^\/parlament(?:\/|$)/u, scope: ['core', 'parliament'] },
  { pattern: /^\/companies(?:\/|$)/u, scope: ['core', 'companies'] },
  { pattern: /^\/(?:entities|entity-analytics|provocare|primarie)(?:\/|$)/u, scope: ['core', 'entities'] },
] as const

export const CATALOG_PARTS = [...new Set(SPLIT_SCOPES.flatMap(({ scope }) => scope))]
