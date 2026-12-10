import { createRequire } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { compile, optimize } from '@tailwindcss/node'
import { PROSE_SPACED_SELECTORS, spellProseSiblingsPerTag } from './prose-adjacent-spacing'

const ROOT = path.resolve(__dirname, '../..')

/** The prose rules the app's Tailwind config ships for `prose` and `prose-sm`, minified as the build ships them. */
async function proseCss(): Promise<string> {
  const compiler = await compile(`@import 'tailwindcss/utilities'; @config './tailwind.config.js';`, { base: ROOT, onDependency: () => undefined })
  return optimize(compiler.build(['prose', 'prose-sm']), { minify: true }).code
}

/** Every rule's selectors (comma lists split outside parentheses), with the rule's declarations. */
function rulesOf(css: string): { readonly selectors: string[]; readonly body: string }[] {
  return [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, list, body]) => ({ selectors: list!.trim().split(/,(?![^(]*\))/), body: body! }))
}

describe('prose adjacent spacing', () => {
  it('ships no sibling rule whose subject is any element, or any element with a class', async () => {
    const all = rulesOf(await proseCss()).flatMap((rule) => rule.selectors)
    expect(all.filter((selector) => /[+~]\s*\*/.test(selector.replace(/\[[^\]]*\]/g, '')))).toEqual([])
    expect(all.filter((selector) => /[+~]\s*\[class/.test(selector))).toEqual([])
  })

  it('still takes the top margin off each spaced element after a rule or a heading, in both sizes', async () => {
    const rules = rulesOf(await proseCss())
    for (const scope of ['.prose', '.prose-sm']) {
      for (const lead of ['hr', 'h2', 'h3', 'h4']) {
        const spelt = rules
          .filter((rule) => rule.body === 'margin-top:0')
          .flatMap((rule) => rule.selectors)
          .filter((selector) => selector.startsWith(`${scope} :where(${lead}+`))
        expect(spelt, `${scope} ${lead}`).toHaveLength(1)
        // The minifier drops the attribute value's quotes.
        expect(spelt[0], `${scope} ${lead}`).toContain(`:where(${PROSE_SPACED_SELECTORS.map((tag) => `${lead}+${tag}`).join(',')})`.replace(/"/g, ''))
      }
    }
  })

  it('takes the top margin off a marked block after a rule or a heading, without a rule of its own', async () => {
    // A component that sets its margin with m-* or my-* (sorted before .prose) relied on `h2 + *` to lose its top margin
    // after a heading; it carries `prose-block` so the per-tag rule still reaches it.
    const css = await proseCss()
    const rules = rulesOf(css)
    for (const scope of ['.prose', '.prose-sm']) {
      for (const lead of ['hr', 'h2', 'h3', 'h4']) {
        const spelt = rules.filter((rule) => rule.body === 'margin-top:0').flatMap((rule) => rule.selectors).find((selector) => selector.startsWith(`${scope} :where(${lead}+`))
        expect(spelt, `${scope} ${lead}`).toContain(`${lead}+.prose-block`)
      }
    }
    expect(rules.filter((rule) => rule.selectors.some((selector) => selector.trim() === '.prose-block'))).toEqual([])
  })

  it('lists every element the typography theme gives a top margin', () => {
    const styles = createRequire(import.meta.url)('@tailwindcss/typography/src/styles') as Record<string, { css?: unknown }>
    const spaced = new Set<string>()
    for (const modifier of Object.values(styles)) {
      for (const part of [modifier.css ?? []].flat() as Record<string, unknown>[]) {
        for (const [selector, value] of Object.entries(part)) {
          const top = (value as { marginTop?: string } | null)?.marginTop
          if (top === undefined || top === '0') continue
          // The last compound of each selector, without its pseudo-classes: `> ul > li > p:first-child` gives `p`.
          // `[class~="lead"]` is the same element as `.lead`.
          for (const one of selector.split(',')) spaced.add(/(?:[^\s>+~[]|\[[^\]]*\])+$/.exec(one.trim())![0].replace(/:.*$/, '').replace('[class~="lead"]', '.lead'))
        }
      }
    }
    expect([...spaced].filter((tag) => !(PROSE_SPACED_SELECTORS as readonly string[]).includes(tag))).toEqual([])
  })

  it('rewrites only the four universal keys, in place', () => {
    const { typography } = spellProseSiblingsPerTag({
      typography: { DEFAULT: { css: [{ color: 'red' }, { p: { marginTop: '1em' }, 'h2 + *': { marginTop: '0' }, table: { marginTop: '2em' } }] } },
    })
    const parts = typography.DEFAULT!.css as readonly Record<string, unknown>[]
    expect(parts[0]).toEqual({ color: 'red' })
    expect(Object.keys(parts[1]!)).toEqual(['p', PROSE_SPACED_SELECTORS.map((tag) => `h2 + ${tag}`).join(', '), 'table'])
  })
})
