// Shared by the runtime, the parts generator and the build's preload check.
// Keep each scope stable: browser activation compares the arrays by identity.
export const SPLIT_SCOPES = [
  { pattern: /^\/$/u, scope: ['core', 'landing'] },
  { pattern: /^\/national-budget(?:\/analytics)?\/?$/u, scope: ['core', 'budget'] },
  { pattern: /^\/legislation(?:\/(?:acts\/[^/]+|analytics|changes|search))?\/?$/u, scope: ['core', 'legislation'] },
  { pattern: /^\/parlament(?:\/|$)/u, scope: ['core', 'parliament'] },
  { pattern: /^\/companies(?:\/|$)/u, scope: ['core', 'companies'] },
  { pattern: /^\/mos-craciun\/?$/u, scope: ['core', 'campaigns'] },
  { pattern: /^\/(?:entities|audit-reports|entity-analytics|provocare|primarie)(?:\/|$)/u, scope: ['core', 'entities'] },
] as const

/** On `window`: the language whose full catalogue the browser has stored for later (`script-chain.ts`). */
export const FULL_CATALOGUE_STORED = '__fullCatalogueStored'

export const CATALOG_PARTS = [...new Set(SPLIT_SCOPES.flatMap(({ scope }) => scope))]
