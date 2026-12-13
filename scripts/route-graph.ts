import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { routeSplitGroups } from '../config/route-code-splitting'
/**
 * The start-up roots besides the eager route files: the client entry, Start's
 * options (`#tanstack-start-entry`), the router and its generated tree (which
 * reaches the lazy route files only through `import()`).
 */
export const START_UP_ROOTS = ['src/client.tsx', 'src/start.ts', 'src/router.tsx', 'src/routeTree.gen.ts']

export const ROOT = path.resolve(import.meta.dirname, '..')
const SUBPATHS: Record<string, { readonly default: string; readonly node?: string }> = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).imports
const CODE = ['.ts', '.tsx', '/index.ts', '/index.tsx']
/** Query keys that make Vite hand back a URL or a string instead of running the module. */
const NOT_RUN = new Set(['url', 'raw'])
/** Files that are never code here, whatever the query. */
const ASSET_FILE = /\.(css|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|txt|md|po)$/
/** Files the bundler compiles into code this walk cannot read: reaching one eagerly fails the test. */
const UNREADABLE = /\.(mdx|vue|svelte)$/

/**
 * The file a local specifier names, as Vite resolves it: the `@/` alias, a
 * root-relative `/src/…`, a relative path, an extensionless or `/index` path,
 * and a `.js` written for a `.ts`/`.tsx` file; a query is read apart. Null for
 * a package or an import Vite does not run (`?url`, `?raw`, a stylesheet, an
 * image). Anything else it cannot find is an error, so that an import the walk
 * does not follow never passes unnoticed.
 */
export function resolve(from: string, specifier: string): string | null {
  const [pathname = '', query = ''] = specifier.split('?', 2)
  let base: string
  if (pathname.startsWith('@/')) base = path.join(ROOT, 'src', pathname.slice(2))
  else if (pathname.startsWith('/')) base = path.join(ROOT, pathname)
  else if (pathname.startsWith('.')) base = path.resolve(path.dirname(from), pathname)
  else if (pathname.startsWith('#')) {
    const target = SUBPATHS[pathname]?.default
    if (!target) throw new Error(`${path.relative(ROOT, from)}: unhandled package import "${specifier}"`)
    base = path.join(ROOT, target)
  } else return null // a package
  if (ASSET_FILE.test(pathname) || [...new URLSearchParams(query).keys()].some((key) => NOT_RUN.has(key))) return null
  const candidates = [base, ...CODE.map((extension) => base + extension)]
  if (/\.jsx?$/.test(base)) candidates.push(...['.ts', '.tsx'].map((extension) => base.replace(/\.jsx?$/, extension)))
  const found = candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile())
  if (!found) throw new Error(`${path.relative(ROOT, from)}: cannot resolve "${specifier}"`)
  if (UNREADABLE.test(found)) throw new Error(`${path.relative(ROOT, from)}: "${specifier}" compiles to code the import walk cannot read`)
  return found
}

/** `import.meta.glob(…, { eager: true })`: Vite turns it into static imports of every match. */
function globMatches(file: string, source: ts.SourceFile, call: ts.CallExpression, includeLazy: boolean): string[] {
  const [patterns, options] = call.arguments
  const eager =
    options !== undefined &&
    ts.isObjectLiteralExpression(options) &&
    options.properties.some((property) => ts.isPropertyAssignment(property) && property.name.getText(source) === 'eager' && property.initializer.kind === ts.SyntaxKind.TrueKeyword)
  if ((!includeLazy && !eager) || patterns === undefined) return []
  const out: string[] = []
  for (const element of ts.isArrayLiteralExpression(patterns) ? [...patterns.elements] : [patterns]) {
    if (!ts.isStringLiteralLike(element)) throw new Error(`${path.relative(ROOT, file)}: a glob with a computed pattern`)
    if (element.text.startsWith('!')) continue
    const cwd = element.text.startsWith('/') ? ROOT : path.dirname(file)
    for (const match of fs.globSync(element.text.replace(/^\//, ''), { cwd })) {
      const found = path.join(cwd, match)
      if (UNREADABLE.test(found)) {
        // Existing bilingual chapters and lessons are content. Fail if they start importing code or using Lingui.
        const content = /^src\/(?:content\/(?:learning|challenges)|features\/studies\/content)\/.*\.mdx$/.test(path.relative(ROOT, found))
        if (content && !/(?:@lingui\/|<Trans\b|\b(?:msg|t)`|\bimport\b\s*[(\w{*]|\bexport\s+.*\bfrom\s)/u.test(fs.readFileSync(found, 'utf8'))) continue
        throw new Error(`${path.relative(ROOT, file)}: cannot check catalogue imports in ${match}`)
      }
      out.push(found)
    }
  }
  return out
}

/** The identifiers a node uses, leaving out property names (`a.b`, `{ b: … }`) and the nodes in `skip`. */
function usedNames(node: ts.Node, into: Set<string>, skip: ReadonlySet<ts.Node> = new Set()): void {
  const visit = (current: ts.Node) => {
    if (skip.has(current)) return
    if (ts.isIdentifier(current)) {
      const parent = current.parent
      const isPropertyName =
        (ts.isPropertyAccessExpression(parent) && parent.name === current) ||
        (ts.isPropertyAssignment(parent) && parent.name === current) ||
        (ts.isMethodDeclaration(parent) && parent.name === current)
      if (!isPropertyName) into.add(current.text)
    }
    ts.forEachChild(current, visit)
  }
  visit(node)
}

/** Every name a declaration binds: `x`, and each name a destructuring pattern (`{ a: x, ...rest }`, `[x, y]`) binds. */
function boundNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text]
  return name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : boundNames(element.name)))
}

/**
 * In a route file, the names the route tree keeps once Start has split the
 * route's components and loader out: the route options that are not split, what is
 * exported, a top-level statement that is not a declaration, and,
 * transitively, the top-level declarations those use. A declaration only a
 * split option uses is moved out with it, initializer and all. Null when the
 * file declares no route.
 */
function namesKeptAfterSplit(source: ts.SourceFile): Set<string> | null {
  const declarations = new Map<string, ts.Node>()
  const roots: ts.Node[] = []
  const split = new Set<ts.Node>()
  let routeId = ''
  let routeOptions: ts.ObjectLiteralExpression | null = null
  const findRoute = (node: ts.Node) => {
    // `createFileRoute('/x')({ … })`, `createRootRouteWithContext<…>()({ … })`.
    if (
      ts.isCallExpression(node) &&
      ts.isCallExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      /^create\w*Route\w*$/.test(node.expression.expression.text)
    ) {
      const [id] = node.expression.arguments
      if (id && ts.isStringLiteralLike(id)) routeId = id.text
      const [options] = node.arguments
      if (options && ts.isObjectLiteralExpression(options)) routeOptions = options
    }
    ts.forEachChild(node, findRoute)
  }
  findRoute(source)
  if (!routeOptions) return null
  const options: ts.ObjectLiteralExpression = routeOptions
  // Start also deletes these server options in the client transform.
  const removed = new Set<string>(['headers', 'ssr', 'server', ...routeSplitGroups({ routeId }).flat()])
  const propertyName = (property: ts.ObjectLiteralElementLike) =>
    property.name && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)) ? property.name.text : null
  // A route that sets its own split groupings is read as unsplit: everything it imports counts.
  const ownGroupings = options.properties.some((property) => propertyName(property) === 'codeSplitGroupings')
  for (const property of ownGroupings ? [] : options.properties) {
    const name = propertyName(property)
    // Only a property's value is moved out; a method (`component() {…}`) stays with the route.
    if (name !== null && removed.has(name) && (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property))) split.add(property)
  }
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) || ts.isImportEqualsDeclaration(statement)) continue
    const exported = ts.canHaveModifiers(statement) && ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      declarations.set(statement.name.text, statement)
      if (exported) roots.push(statement)
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        for (const name of boundNames(declaration.name)) declarations.set(name, declaration)
        // A declaration is kept when eager code uses it, or exported; one only the split options use goes with
        // them (the splitter removes it, initializer and imports, from the route file).
        if (exported) roots.push(declaration)
      }
    } else if (ts.isClassDeclaration(statement) && statement.name) {
      declarations.set(statement.name.text, statement)
      roots.push(statement)
    } else if (!ts.isInterfaceDeclaration(statement) && !ts.isTypeAliasDeclaration(statement)) {
      roots.push(statement)
    }
  }
  const kept = new Set<string>()
  const pending = [...roots]
  const scanned = new Set<ts.Node>()
  while (pending.length > 0) {
    const node = pending.pop()!
    if (scanned.has(node)) continue
    scanned.add(node)
    const names = new Set<string>()
    // The route's own declaration runs, its split options do not.
    usedNames(node, names, split)
    for (const name of names) {
      if (kept.has(name)) continue
      kept.add(name)
      const declaration = declarations.get(name)
      if (declaration) pending.push(declaration)
    }
  }
  return kept
}

/**
 * The modules a file loads when it is evaluated: value imports and re-exports
 * (not type-only ones), `require()`, and the matches of eager globs; with
 * `import()` and lazy globs only for the full route walk. In a route file, an import only the split-out
 * options use is not loaded with the route tree.
 */
export function valueImports(file: string, code = fs.readFileSync(file, 'utf8'), includeLazy = false): { readonly specifiers: string[]; readonly files: string[] } {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true)
  // The root route's component is the app shell, loaded before the first render: Start splits only the other routes'.
  const splits = file.startsWith(path.join(ROOT, 'src/routes') + path.sep) && path.basename(file) !== '__root.tsx'
  const kept = splits && !includeLazy ? namesKeptAfterSplit(source) : null
  const specifiers: string[] = []
  const files: string[] = []
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause
      if (clause?.isTypeOnly) continue
      const named = clause?.namedBindings
      const onlyTypes = clause && !clause.name && named && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((element) => element.isTypeOnly)
      if (onlyTypes) continue
      if (kept && clause) {
        const bindings = [
          ...(clause.name ? [clause.name.text] : []),
          ...(named && ts.isNamespaceImport(named) ? [named.name.text] : []),
          ...(named && ts.isNamedImports(named) ? named.elements.filter((element) => !element.isTypeOnly).map((element) => element.name.text) : []),
        ]
        if (bindings.length > 0 && !bindings.some((binding) => kept.has(binding))) continue
      }
      specifiers.push((statement.moduleSpecifier as ts.StringLiteral).text)
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && !statement.isTypeOnly) {
      const clause = statement.exportClause
      const onlyTypes = clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((element) => element.isTypeOnly)
      if (!onlyTypes) specifiers.push((statement.moduleSpecifier as ts.StringLiteral).text)
    } else if (ts.isImportEqualsDeclaration(statement) && !statement.isTypeOnly && ts.isExternalModuleReference(statement.moduleReference)) {
      specifiers.push((statement.moduleReference.expression as ts.StringLiteral).text)
    }
  }
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      const [first] = node.arguments
      if (includeLazy && callee.kind === ts.SyntaxKind.ImportKeyword) {
        if (!first || !ts.isStringLiteralLike(first)) throw new Error(`${path.relative(ROOT, file)}: computed import needs a catalogue assignment`)
        specifiers.push(first.text)
      }
      if (ts.isIdentifier(callee) && callee.text === 'require' && first && ts.isStringLiteralLike(first)) specifiers.push(first.text)
      if (ts.isPropertyAccessExpression(callee) && callee.getText(source) === 'import.meta.glob') files.push(...globMatches(file, source, node, includeLazy))
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  // The startup graph follows the browser target. Full coverage also needs the server target.
  if (includeLazy) {
    for (const specifier of specifiers) {
      const server = SUBPATHS[specifier]?.node
      if (server) files.push(path.join(ROOT, server))
    }
  }
  return { specifiers, files }
}

export function eagerRouteFiles(): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.tsx?$/.test(entry.name) && !/\.lazy\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.startsWith('-')) out.push(full)
    }
  }
  walk(path.join(ROOT, 'src/routes'))
  return out
}

/** Every module loaded at start-up, with the chain that first reached it. A bare package in `packages` is recorded under its name. */
export function staticGraph(roots: readonly string[], packages: readonly string[] = []): Map<string, readonly string[]> {
  const reached = new Map<string, readonly string[]>()
  const queue: [string, readonly string[]][] = roots.map((file) => [file, [file]])
  while (queue.length > 0) {
    const [file, chain] = queue.shift()!
    const rel = path.relative(ROOT, file)
    if (reached.has(rel)) continue
    const relativeChain = chain.map((step) => path.relative(ROOT, step))
    reached.set(rel, relativeChain)
    if (!/\.[mc]?[jt]sx?$/.test(file)) continue // data (JSON): reached, imports nothing
    const { specifiers, files } = valueImports(file)
    for (const specifier of specifiers) {
      if (packages.includes(specifier) && !reached.has(specifier)) reached.set(specifier, [...relativeChain, specifier])
    }
    for (const next of [...specifiers.map((specifier) => resolve(file, specifier)), ...files]) if (next) queue.push([next, [...chain, next]])
  }
  return reached
}
