import path from 'node:path'
import { resolve } from '../../scripts/route-graph'
import fs from 'node:fs'
import { getCatalogNamesForPathname } from '@/lib/i18n'
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'
import { compilePart, descriptors, routeSection, localeParts } from '../../scripts/locale-parts'

type Messages = Readonly<Record<string, unknown>>
function checkCoverage({
  locale,
  route,
  required,
  names,
  parts,
}: {
  readonly locale: string
  readonly route: string
  readonly required: Iterable<string>
  readonly names: readonly string[]
  readonly parts: Readonly<Record<string, Messages>>
}) {
  const loaded = new Map<string, unknown>()
  for (const name of names) {
    for (const [id, value] of Object.entries(parts[name])) {
      if (loaded.has(id) && !isDeepStrictEqual(loaded.get(id), value)) throw new Error(`${locale} ${route}: conflicting copy of ${id}`)
      loaded.set(id, value)
    }
  }
  for (const id of required) if (!loaded.has(id)) throw new Error(`${locale} ${route}: missing ${id} in ${names.join(', ')}`)
}

it('activates the 2027 proposal catalogue only on the dedicated budget route', () => {
  for (const pathname of ['/', '/cookie-policy', '/national-budget', '/national-budget/analytics', '/national-budget/2027/proiecte']) {
    expect(getCatalogNamesForPathname(pathname)).not.toContain('proposal')
  }
  expect(getCatalogNamesForPathname('/national-budget')).toEqual(['core', 'budget'])
  expect(getCatalogNamesForPathname('/national-budget/analytics/')).toEqual(['core', 'budget'])
  expect(getCatalogNamesForPathname('/national-budget/2027/proiect')).toEqual(['core', 'proposal'])
  expect(getCatalogNamesForPathname('/National-budget/2027/proiect/')).toContain('proposal')
})

describe('catalogue coverage', () => {
  const page = { locale: 'ro', route: '/legislation/acts/$actId', required: ['shell', 'title'], names: ['core', 'legislation'] }
  const parts = { core: { shell: 'Acasă' }, legislation: { title: 'Lege' } }

  it('covers the ids of the page and its shell', () => {
    checkCoverage({ ...page, parts })
  })

  it('rejects a missing id even when the full catalogue contains it', () => {
    expect(() => checkCoverage({ ...page, parts: { ...parts, legislation: {}, messages: parts.legislation } })).toThrow(/missing title/)
  })

  it('covers bill ids with the selected parliament pair alone', () => {
    const route = '/parlament/proiecte/23698'
    const bill = { locale: 'ro', route, required: ['shell', 'bill'], names: getCatalogNamesForPathname(route) }
    const parts = { core: { shell: 'Acasă' }, parliament: { bill: 'Proiect' }, messages: { bill: 'Proiect' } }
    checkCoverage({ ...bill, parts })
    expect(() => checkCoverage({ ...bill, parts: { ...parts, parliament: {} } })).toThrow(/missing bill in core, parliament/)
  })

  it('covers entity ids with the selected entity pair alone', () => {
    const route = '/entities/4305857'
    const entity = { locale: 'ro', route, required: ['shell', 'place'], names: getCatalogNamesForPathname(route) }
    const parts = { core: { shell: 'Acasă' }, entities: { place: 'Primărie' }, messages: { shell: 'Acasă', place: 'Primărie' } }
    checkCoverage({ ...entity, parts })
    expect(() => checkCoverage({ ...entity, parts: { ...parts, entities: {} } })).toThrow(/missing place in core, entities/)
  })

  it('covers company ids with the selected company pair alone', () => {
    const route = '/companies/1590082'
    const company = { locale: 'ro', route, required: ['shell', 'company'], names: getCatalogNamesForPathname(route) }
    const parts = { core: { shell: 'Acasă' }, companies: { company: 'Firmă' }, messages: { shell: 'Acasă', company: 'Firmă' } }
    checkCoverage({ ...company, parts })
    expect(() => checkCoverage({ ...company, parts: { ...parts, companies: {} } })).toThrow(/missing company in core, companies/)
  })

  it('rejects a conflicting copy', () => {
    expect(() => checkCoverage({ ...page, parts: { ...parts, core: { ...parts.core, title: 'Act' } } })).toThrow(/conflict.*title/)
  })

  it('rejects unknown package subpaths and direct MDX imports even in lazy views', () => {
    const file = path.resolve('src/routes/index.tsx')
    expect(() => resolve(file, '#unmapped')).toThrow(/#unmapped/)
    const [chapter] = fs.globSync('src/features/studies/content/*/chapters/*.mdx')
    expect(() => resolve(file, '/' + chapter)).toThrow(/mdx/)
  })

  it('names the locale, part and id of a broken translation', () => {
    expect(() => compilePart({ locale: 'ro', name: 'legislation', messages: { invalid: '{count, plural,' } })).toThrow(/ro.*legislation.*invalid/)
  })

  it('requires an assignment for each route family', () => {
    expect(() => routeSection({ file: 'src/routes/new-section/index.tsx' })).toThrow(/unassigned.*new-section/)
  })
})

it('covers every route from the actual Lingui descriptors, including lazy and server imports', async () => {
  const { sections, languages, config } = await localeParts()
  expect(sections.get('core')).toContain('src/server.ts')
  expect(sections.get('core')).toContain('src/server/agent/markdown-response.ts')
  expect(sections.get('companies')).toContain('src/features/private-companies/agent/company-markdown.ts')
  expect(sections.get('core')).not.toContain('src/features/private-companies/agent/company-markdown.ts')
  const files = new Set([...sections.values()].flatMap((files) => [...files]))
  expect(files).toContain('src/lib/classification-trees.browser.ts')
  expect(files).toContain('src/lib/classification-trees.server.ts')
  const byFile = await descriptors({ files, config })
  const catalogs = import.meta.glob<{ messages: Record<string, unknown> }>('./*/*.po')
  for (const [locale, modules] of languages) {
    const { messages } = await catalogs[`./${locale}/messages.po`]()
    const parts: Record<string, Record<string, unknown>> = {}
    for (const [name, source] of Object.entries(modules)) {
      const url = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
      parts[name] = (await import(/* @vite-ignore */ url)).messages
    }
    // Compare every generated copy with the real Vite compiler, including context and plural forms.
    expect(Object.assign({}, ...Object.values(parts))).toEqual(messages)
    for (const [name, part] of Object.entries(parts)) {
      checkCoverage({ locale, route: name, names: ['messages', name], required: [], parts: { messages, [name]: part } })
    }
    const required = new Map([...sections].map(([name, files]) => [name, new Set([...files].flatMap((file) => byFile.get(file) ?? []))]))
    // Each family is a superset of every route in it. Check the planned pieces even before rollout.
    for (const name of Object.keys(parts)) {
      checkCoverage({ locale, route: name, names: name === 'core' ? ['core'] : ['core', name], required: required.get(name)!, parts })
    }

    // Also check what each generated path actually loads. Admin and PNRR intentionally override some main strings.
    const available: Record<string, Messages> = {
      ...parts,
      messages,
      admin: (await catalogs[`./${locale}/admin.po`]()).messages,
      proposal: (await catalogs[`./${locale}/proposal.po`]()).messages,
      pnrr: (await catalogs[`./${locale}/pnrr.po`]()).messages,
    }
    // The full catalogue and the proposal can be active together during client-side navigation.
    checkCoverage({ locale, route: 'proposal', names: ['messages', 'proposal'], required: [], parts: available })
    const paths = [...fs.readFileSync('src/routeTree.gen.ts', 'utf8').matchAll(/fullPath: '([^']+)'/gu)]
    expect(paths.length).toBeGreaterThan(200)
    for (const [, route] of paths) {
      const section = routeSection({ file: `src/routes/${route.slice(1) || 'index'}` })
      const names = getCatalogNamesForPathname(route.replace('$actId', '105735'))
      const loaded = Object.assign({}, ...names.map((name) => available[name]))
      for (const id of [...required.get('core')!, ...required.get(section)!]) {
        if (!(id in loaded)) throw new Error(`${locale} ${route}: missing ${id} in ${names.join(', ')}`)
      }
    }
  }
}, 120_000)
