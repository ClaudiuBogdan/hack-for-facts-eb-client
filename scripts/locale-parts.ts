import fs from 'node:fs'
import path from 'node:path'
import { createCompiledCatalog, extractor, getCatalogs } from '@lingui/cli/api'
import { getConfig, type LinguiConfigNormalized } from '@lingui/conf'
import { CATALOG_PARTS } from '../src/lib/catalog-scopes'
import { resolve, ROOT, START_UP_ROOTS, staticGraph, valueImports } from './route-graph'

const SECTIONS: Record<string, readonly string[]> = {
  landing: ['index', 'landing'],
  companies: ['companies', 'private-companies'],
  entities: ['entities', 'audit-reports', 'court-audits', 'entity-analytics', 'commitments', 'entity-groups', 'challenges', 'provocare', 'primarie'],
  procurement: ['procurement', 'achizitii'],
  legislation: ['legal', 'legislation'],
  parliament: ['parlament', 'parliament'],
  budget: ['national-budget', 'budget-explorer'],
  elections: ['elections', 'alegeri'],
  justice: ['justice', 'justitie'],
  statistics: ['statistics', 'ins', 'eurostat'],
  maps: ['maps', 'map', 'advanced-map-analytics', 'advanced-map-datasets', 'budget-map', 'map-analysis', 'map-viewer', 'maps-hub'],
  charts: ['charts'],
  campaigns: ['campaigns', 'bugete-locale-2026', 'budget-2026', 'buget-national-2026', 'mos-craciun'],
  learning: ['learning', '$lang'],
  ngos: ['ngos', 'ong'],
  enterprises: ['public-enterprises', 'intreprinderi-publice'],
  institutions: ['public-institutions'],
  investments: ['public-investments', 'investitii-publice'],
  other: [
    'agent',
    'ai',
    'alerts',
    'api',
    'backend',
    'certificates',
    'classifications',
    'connect',
    'cookie-policy',
    'cookies',
    'development',
    'privacy',
    'research',
    'settings',
    'share',
    'sign-in',
    'sign-up',
    'sitemap-{$file}',
    'sitemap',
    'studies',
    'studii',
    'terms',
    'test-error',
    'unsubscribe',
  ],
  admin: ['admin'],
  pnrr: ['pnrr'],
}

export function routeSection({ file }: { readonly file: string }): string {
  if (
    file.startsWith('src/features/national-budget/proposal/') ||
    file.startsWith('src/routes/national-budget.2027.proiect.') ||
    file === 'src/routes/national-budget/2027/proiect'
  ) return 'proposal'
  const [, folder, name] = file.split('/')
  if (folder === 'components' && !['entities', 'entity-analytics', 'charts', 'maps', 'commitments'].includes(name)) return 'core'
  if (!['features', 'routes', 'components'].includes(folder) || name === '__root.tsx') return 'core'
  const family = name.replace('[.]', '.').split('.')[0].replace(/_$/, '')
  const section = Object.keys(SECTIONS).find((key) => SECTIONS[key].includes(family))
  if (!section && folder === 'routes') throw new Error(`unassigned route: ${file}`)
  return section ?? 'core'
}

/** All files of a family, including layouts, errors, lazy views and server-only loaders. */
function sectionFiles() {
  const common = staticGraph(START_UP_ROOTS.map((file) => path.join(ROOT, file)))
  const sections = new Map<string, Set<string>>([['core', new Set([...START_UP_ROOTS, 'src/server.ts'])]])
  for (const file of fs.globSync('src/routes/**/*.{ts,tsx}')) {
    if (file.includes('/-') || file.includes('.test.')) continue
    const name = routeSection({ file })
    if (!sections.has(name)) sections.set(name, new Set())
    sections.get(name)!.add(file)
  }
  const imports = new Map<string, string[]>()
  for (const [section, files] of sections) {
    for (const file of files) {
      // The generated tree links every lazy view. Each is a separate root above.
      if (file === 'src/routeTree.gen.ts' || file.startsWith('src/development/') || !/\.[jt]sx?$/.test(file)) continue
      if (!imports.has(file)) {
        const from = path.join(ROOT, file)
        const edges = valueImports(from, undefined, true)
        const targets = [...edges.specifiers.map((specifier) => resolve(from, specifier)), ...edges.files]
        imports.set(
          file,
          targets.flatMap((target) => (target ? [path.relative(ROOT, target)] : [])),
        )
      }
      for (const target of imports.get(file)!) {
        // Markdown is rendered only for the matched feature. Include each renderer's own imports there.
        if (file === 'src/server/agent/markdown-response.ts' && target.startsWith('src/features/')) {
          sections.get(routeSection({ file: target }))!.add(target)
          continue
        }
        // This registry dispatches to just the requested card's adapter.
        if (file === 'src/server/share-images/registry.ts' && target.includes('/adapters/')) {
          const cards: Record<string, string> = {
            map: 'maps',
            company: 'companies',
            entity: 'entities',
            'national-budget': 'budget',
            pnrr: 'pnrr',
            'legal-act': 'legislation',
            'ins-dataset': 'statistics',
            'ins-place': 'statistics',
            vote: 'parliament',
            bill: 'parliament',
            enterprise: 'enterprises',
          }
          const owner = cards[path.parse(target).name]
          if (!owner) throw new Error(`unassigned share image: ${target}`)
          if (owner !== section) continue
        }
        files.add(target)
      }
    }
  }
  // The eager tree imports the heads for routes with separate catalogues but calls them only on their own routes.
  // Their descriptors are checked with their existing extra catalogues below.
  for (const file of common.keys()) {
    if (!['admin', 'pnrr', 'proposal'].includes(routeSection({ file }))) sections.get('core')!.add(file)
  }
  return sections
}

// PO references can lag behind a move or a second use of an existing id.
export async function descriptors({ files, config }: { readonly files: Iterable<string>; readonly config: LinguiConfigNormalized }) {
  if (!('extract' in extractor)) throw new Error('Expected the Lingui per-file extractor')
  const byFile = new Map<string, string[]>()
  for (const file of files) {
    if (!extractor.match(file) || file.startsWith('src/development/') || file.startsWith('src/locales/')) continue
    const code = fs.readFileSync(file, 'utf8')
    if (!code.includes('@lingui/')) continue
    const ids: string[] = []
    await extractor.extract(file, code, ({ id }) => ids.push(id), { linguiConfig: config })
    byFile.set(file, ids)
  }
  return byFile
}

export function compilePart({ locale, name, messages }: { readonly locale: string; readonly name: string; readonly messages: Record<string, string> }) {
  const { source, errors } = createCompiledCatalog(locale, messages, { namespace: 'es' })
  const failure = errors[0]
  if (failure) throw new Error(`${locale}/${name}: cannot compile ${failure.id}: ${failure.error.message}`, { cause: failure.error })
  return source
}

export async function localeParts() {
  const config = getConfig({ configPath: 'lingui.runtime.config.ts' })
  const catalogs = await getCatalogs(config)
  const main = catalogs.find((catalog) => path.basename(catalog.path) === 'messages')!
  const entries = await main.read(config.sourceLocale)
  if (!entries) throw new Error('Missing source catalogue')
  const sections = sectionFiles()
  const shell = await descriptors({ files: sections.get('core')!, config })
  const startup = new Set([...shell.values()].flat())
  const ids = new Map<string, Set<string>>()
  for (const name of sections.keys()) if (!['admin', 'pnrr', 'proposal'].includes(name)) ids.set(name, new Set())
  for (const [id, entry] of Object.entries(entries)) {
    const origins = (entry.origin ?? []).map(([file]) => file)
    const owners = new Set(origins.map((file) => routeSection({ file })))
    if (owners.size !== 1 || owners.has('core') || startup.has(id)) {
      ids.get('core')!.add(id)
      continue
    }
    for (const [name, part] of ids) {
      if (owners.has(name) || origins.some((file) => sections.get(name)!.has(file))) part.add(id)
    }
  }
  const languages = new Map<string, Record<string, string>>()
  for (const locale of config.locales) {
    const { messages } = await main.getTranslations(locale, config)
    const modules: Record<string, string> = {}
    for (const [name, keys] of ids) {
      const selected = Object.fromEntries([...keys].sort().map((id) => [id, messages[id]]))
      modules[name] = compilePart({ locale, name, messages: selected })
    }
    languages.set(locale, modules)
  }
  return { sections, languages, config }
}

export async function generateLocaleParts() {
  const { languages } = await localeParts()
  for (const [locale, modules] of languages) {
    const directory = `src/locales/${locale}/parts`
    fs.mkdirSync(directory, { recursive: true })
    // Compile every planned section for coverage, but ship only those the router selects.
    for (const name of CATALOG_PARTS) {
      const source = modules[name]
      const file = `${directory}/catalog-${name}.js`
      if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== source) fs.writeFileSync(file, source)
    }
  }
}
