/**
 * JSON-LD as a crawler reads it, for head tests.
 *
 * Search Console treats any typed object as an item, nested ones included (an `isBasedOn` source, a `publisher`, a
 * `@graph` entry): a `Dataset` inside a profile's `WebPage` was reported as a Dataset missing its description (5 Dec
 * 2026). So the tests walk every object in every `application/ld+json` script, not only the top-level nodes.
 */

export type JsonLdNode = Readonly<Record<string, unknown>>

type HeadScript = { readonly type?: string; readonly children?: string }

/** Every object in the head's JSON-LD scripts, at any depth, in document order. */
export function jsonLdNodes(scripts: readonly HeadScript[]): JsonLdNode[] {
  const nodes: JsonLdNode[] = []
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (value === null || typeof value !== 'object') return
    nodes.push(value as JsonLdNode)
    Object.values(value).forEach(visit)
  }
  for (const script of scripts) {
    if (script.type === 'application/ld+json') visit(JSON.parse(script.children ?? 'null'))
  }
  return nodes
}

/** The nodes of one schema.org type, at any depth. */
export function jsonLdNodesOfType(scripts: readonly HeadScript[], type: string): JsonLdNode[] {
  return jsonLdNodes(scripts).filter((node) => node['@type'] === type)
}
