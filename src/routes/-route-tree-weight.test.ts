import fs from 'node:fs'
import path from 'node:path'
import { eagerRouteFiles, resolve, ROOT, START_UP_ROOTS, staticGraph, valueImports } from '../../scripts/route-graph'
import { describe, expect, it } from 'vitest'

/**
 * What the browser loads before the first render. Every page loads every route
 * file's eager part (`*.lazy.tsx` aside), so whatever those import at module
 * level is loaded and evaluated on every page. A family whose URL contract has
 * moved to its own lazy module (`docs/route-contracts.md`) lists here the
 * modules that must stay out: its data schemas, its API adapters and its mocks.
 * Each must be reached only through a split loader, lazy component or dynamic import.
 */
const KEPT_OUT: readonly { readonly family: string; readonly modules: readonly RegExp[] }[] = [
  {
    family: 'legislation',
    modules: [/^src\/schemas\/legal\.ts$/, /^src\/features\/legal\/api\//, /^src\/features\/legal\/mocks\//],
  },
  {
    family: 'statistics',
    modules: [/^src\/schemas\/statistics\.ts$/, /^src\/features\/statistics\/(api|hooks)\//],
  },
  { family: 'entity profile', modules: [/^src\/lib\/(hooks\/useEntityDetails|queries\/entity-identity)\.ts$/] },
  { family: 'entity analytics', modules: [/^src\/lib\/entity-analytics-query\.ts$/] },
  { family: 'parliament', modules: [/^src\/schemas\/parliament\.ts$/] },
  {
    family: 'procurement',
    modules: [
      /^src\/schemas\/procurement-hub\.ts$/,
      /^src\/features\/procurement\/lib\/(analytics-legacy|analytics-text|contract-award-model|country-names)\.ts$/,
    ],
  },
  {
    family: 'campaign admin',
    modules: [/^src\/features\/campaigns\/buget\/admin\/(constants|schemas\/search-schema)\.ts$/],
  },
  // The map previews' definitions build and parse four map states when they load.
  { family: 'entity page map previews', modules: [/^src\/features\/challenges\/components\/analysis\/challenge-entity-public-maps\.ts$/] },
  { family: 'audit reports', modules: [/^src\/features\/court-audits\/(?!search\.ts$)/] },
  { family: 'NGO registry', modules: [/^src\/features\/ngos\/registry\/api\.ts$/] },
  // Reached by the NGO pages' and procurement analytics' heads only for a company's display name.
  {
    family: 'private-company profile',
    modules: [/^src\/schemas\/private-company(-registry|-main-activity)?\.ts$/, /^src\/features\/private-companies\/lib\/company-profile-model\.ts$/],
  },
  // The proposal, its aggregation and its charts must never enter the landing's static graph.
  { family: 'budget analytics', modules: [/^src\/features\/national-budget\/analytics\/lib\/(analytics-state|series|exact)\.ts$/] },
  { family: 'budget proposal', modules: [/^src\/features\/national-budget\/proposal\//, /^src\/schemas\/budget-proposal\.ts$/] },
  { family: 'justice', modules: [/^src\/schemas\/judicial\.ts$/, /^src\/features\/justice\/(api|fixtures)\//] },
  { family: 'elections', modules: [/^src\/schemas\/elections-catalog\.ts$/, /^src\/features\/elections\/(api|mocks)\//] },
  { family: 'public investments', modules: [/^src\/features\/public-investments\/(api|mocks)\//] },
  { family: 'entity search', modules: [/^src\/features\/entity-search\/api\//] },
  {
    family: 'charts and company analytics',
    modules: [
      /^src\/schemas\/(charts|company-analytics|advanced-map-analytics|alerts)\.ts$/,
      /^src\/components\/charts\/chartsStore\.ts$/,
      /^src\/components\/entities\/EntitySearch\/index\.tsx$/,
      /^src\/features\/private-companies\/lib\/company-analytics-url\.ts$/,
    ],
  },
  // The root's head names the ready-made cards by address (`src/lib/share-cards.ts`); what draws them stays on the server.
  { family: 'share cards', modules: [/^src\/server\/share-images\//] },
  // The pages' lists, their server read and their explorer load with the pages; only the heads' texts are eager.
  {
    family: 'classifications',
    modules: [
      /^src\/lib\/(classification-(page-(server|facts)|explorer-utils|search-fold|trees\.(server|browser))|classifications|description-loader)\.ts$/,
      /^src\/assets\/(functional|economic)-classifications-/,
      /^src\/components\/classification-explorer\//,
    ],
  },
  { family: 'entity groups', modules: [/^src\/features\/entity-groups\/(api|components)\//] },
  // An allowlist (docs/studies/README.md): only the index (literals), its types and `localized`, the URL contract and
  // the head builders may load at start-up. Every other studies module, a new one included, loads with its routes.
  {
    family: 'studies',
    modules: [
      /^src\/features\/studies\/(?!registry\/(study-index|study-types)\.ts$|lib\/(studies-route-contract|study-head|study-route-head)\.ts$)/,
    ],
  },
]

const DEFERRED_PACKAGES = ['sonner', 'react-hotkeys-hook', 'fflate']

describe('the start-up graph', () => {
  const graph = staticGraph([...START_UP_ROOTS.map(root => path.join(ROOT, root)), ...eagerRouteFiles()], DEFERRED_PACKAGES)

  it.each(DEFERRED_PACKAGES)('keeps %s out of the shell', (name) => {
    expect(graph.get(name)).toBeUndefined()
  })

  it('is walked from the start-up roots and the eager route files', () => {
    for (const root of [...START_UP_ROOTS, 'src/routes/__root.tsx', 'src/schemas/legal-search.ts']) expect(graph.has(root), root).toBe(true)
    expect(graph.size).toBeGreaterThan(200)
  })

  it('follows what the bundler keeps and skips what it drops', () => {
    // Parsed from memory as if it were a route file: nothing is written under src/routes.
    const file = path.join(ROOT, 'src/routes/legislation/probe.tsx')
    const probe = (code: string) => {
      const { specifiers, files } = valueImports(file, code)
      return [...specifiers.map((specifier) => resolve(file, specifier)), ...files].map((found) => found && path.relative(ROOT, found))
    }
    expect(probe("import { a } from '@/schemas/legal.js'")).toEqual(['src/schemas/legal.ts'])
    expect(probe("import '/src/schemas/legal.ts'")).toEqual(['src/schemas/legal.ts'])
    expect(probe("import { a } from '@/schemas/legal.ts?inline&x=1'")).toEqual(['src/schemas/legal.ts'])
    expect(probe("export * from '../../schemas/legal'")).toEqual(['src/schemas/legal.ts'])
    expect(probe("export * as legal from '../../schemas/legal'")).toEqual(['src/schemas/legal.ts'])
    expect(probe("import '@/schemas/legal'")).toEqual(['src/schemas/legal.ts'])
    expect(probe("const legal = require('../../schemas/legal')")).toEqual(['src/schemas/legal.ts'])
    expect(probe("const all = import.meta.glob('/src/schemas/legal.ts', { eager: true })")).toEqual(['src/schemas/legal.ts'])
    expect(probe("const lazy = import.meta.glob('/src/schemas/legal.ts')")).toEqual([])
    expect(
      probe("import type { A } from '@/schemas/legal'\nimport { type B } from '@/schemas/legal'\nexport { type C } from '@/schemas/legal'\nexport type { D } from '@/schemas/legal'"),
    ).toEqual([])
    expect(probe("const m = () => import('@/schemas/legal')")).toEqual([])
    expect(probe("import font from '@/assets/fonts/inter-latin.woff2?url'\nimport text from '@/schemas/legal.ts?raw&x=1'")).toEqual([null, null])
    expect(() => probe("import { a } from '@/schemas/no-such-module'")).toThrow(/cannot resolve/)
  })

  it('uses the same split groups as the Start client build', () => {
    expect(fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8')).toMatch(/splitBehavior:\s*routeSplitGroups/u)
  })

  it('leaves out dependencies used only by split components and loaders', () => {
    const file = path.join(ROOT, 'src/routes/legislation/probe.tsx')
    const kept = (code: string) => valueImports(file, code).specifiers
    const route = (options: string, rest = '') =>
      `import { createFileRoute } from '@tanstack/react-router'\nimport { a } from '@/lib/a'\nimport { b } from '@/lib/b'\n${rest}\nexport const Route = createFileRoute('/x')({ ${options} })`
    // Only the component uses `a`, directly or through a local function: split off with it.
    expect(kept(route('component: () => a()'))).toEqual(['@tanstack/react-router'])
    expect(kept(route('component: Page, errorComponent: Failed', 'function Page() { return a() }\nconst Failed = () => b()'))).toEqual(['@tanstack/react-router'])
    expect(kept(route('loader: () => a(), headers: () => b()'))).toEqual(['@tanstack/react-router'])
    expect(kept(route('loader: () => a(), beforeLoad: () => a(), validateSearch: b'))).toEqual(['@tanstack/react-router', '@/lib/a', '@/lib/b'])
    // Client-only editors run their loader on first entry. The chart store is also written by the loader and read by onEnter.
    for (const id of ['/charts/$chartId', '/maps/editor/$mapId']) {
      expect(kept(route('loader: () => a(), component: () => b()').replace('/x', id))).toEqual(['@tanstack/react-router', '@/lib/a'])
    }
    // The pending component, head and search validation stay in the route file.
    expect(kept(route('pendingComponent: Pending', 'function Pending() { return a() }'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    expect(kept(route('head: () => headOf(), component: () => b()', 'function headOf() { return a() }'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    // A declaration goes with whoever uses it: neither a split loader nor a split component keeps it eager.
    expect(kept(route('loader: () => logger, component: () => b()', 'const logger = a()'))).toEqual(['@tanstack/react-router'])
    expect(kept(route('component: () => data', 'const data = a()'))).toEqual(['@tanstack/react-router'])
    // A top-level statement runs, and an export stays.
    expect(kept(route('component: () => b()', 'a()'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    expect(kept(route('component: () => b()', 'export function helper() { return a() }'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    // A component written as a method is not split.
    expect(kept(route('component() { return a() }'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    // A destructured declaration the head uses is kept, its source with it.
    expect(kept(route('head: () => statuses, component: () => b()', 'const { options: statuses } = a'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    expect(kept(route('head: () => first, component: () => b()', 'const [, first] = a'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    // A route that sets its own split groupings is not split by this model.
    expect(kept(route('codeSplitGroupings: [], component: () => a()'))).toEqual(['@tanstack/react-router', '@/lib/a'])
    // A side-effect import always stays; a module that declares no route is not split.
    expect(kept("import '@/lib/a'\nexport const x = 1")).toEqual(['@/lib/a'])
    expect(kept("import { a } from '@/lib/a'\nexport const Page = () => a()")).toEqual(['@/lib/a'])
  })

  it.each(KEPT_OUT.map(({ family, modules }) => [family, modules] as const))('%s: carries none of its data schemas, API adapters or mocks', (_family, modules) => {
    const carried = [...graph].filter(([rel]) => modules.some((pattern) => pattern.test(rel))).map(([rel, chain]) => `${rel}\n    via ${chain.join('\n     -> ')}`)
    expect(carried, 'import these from a split loader or a lazy component').toEqual([])
  })
})

it('loads the entity budget distribution only when its section renders', () => {
  const page = path.join(ROOT, 'src/features/challenges/components/analysis/challenge-entity-analysis-page.tsx')
  const graph = staticGraph([page, path.join(ROOT, 'src/routes/entities.$cui.lazy.tsx')])
  expect(graph.has('src/features/challenges/components/analysis/entity-budget-distribution-section.tsx')).toBe(true)
  for (const module of ['entity-budget-distribution', 'challenge-entity-grouped-line-items']) {
    const file = `src/features/challenges/components/analysis/${module}.tsx`
    expect(graph.get(file), file).toBeUndefined()
  }
})
