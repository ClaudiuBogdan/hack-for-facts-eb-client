import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import economic from '@/assets/economic-classifications-general-ro.json'
import functional from '@/assets/functional-classifications-general-ro.json'
import type { ClassificationTreeNode } from './classification-tree-types'

/** The texts of the classification pages: each stands on the page of its code, in the HTML, for anybody to quote. */
const KINDS = ['functional', 'economic'] as const
const texts = KINDS.flatMap((kind) => {
  const folder = join('public/assets/text/ro', kind)
  return readdirSync(folder)
    .filter((name) => name.endsWith('.md'))
    .map((name) => {
      const body = readFileSync(join(folder, name), 'utf8')
      return { kind, code: name.replace(/\.md$/u, ''), body, heading: /^#+ +(.*)$/mu.exec(body)?.[1] ?? '' }
    })
})

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim()

function namesOf(nodes: readonly ClassificationTreeNode[], into = new Map<string, string>()): Map<string, string> {
  for (const node of nodes) {
    if (node.code) into.set(node.code, fold(node.description))
    namesOf(node.children ?? [], into)
  }
  return into
}
const NAMES = { functional: namesOf(functional as ClassificationTreeNode[]), economic: namesOf(economic as ClassificationTreeNode[]) }

/** The codes a heading writes; `61.[01/02].03` and `65.0X.03` leave the budget open. */
const codesIn = (heading: string) => heading.match(/\d+(?:\.(?:\d+|\[[\d/]+\]|0?X+))*/gu) ?? []

/** A code as the pages write it (`61.03`), or with the budget's own number inside (`61.01.03`). */
function isCodeOf(written: string, code: string): boolean {
  if (written === code) return true
  const [chapter, , ...rest] = written.split('.')
  return rest.length > 0 && [chapter, ...rest].join('.') === code
}

describe('the texts of the classification pages', () => {
  it('are there to check', () => {
    expect(texts.length).toBeGreaterThan(150)
  })

  it('stand on the page of the code their heading names', () => {
    const elsewhere = texts.filter(({ heading, code }) => {
      const written = codesIn(heading).filter((text) => text.includes('.') || text.length === 2)
      return written.length > 0 && !written.some((text) => isCodeOf(text, code))
    })
    expect(elsewhere.map(({ kind, code, heading }) => `${kind} ${code}: ${heading}`)).toEqual([])
  })

  it('are not about the code of the same number in the other classification', () => {
    const swapped = texts.filter(({ kind, code, heading }) => {
      const other = NAMES[kind === 'functional' ? 'economic' : 'functional'].get(code)
      const own = NAMES[kind].get(code)
      return other !== undefined && fold(heading).includes(other) && !(own && fold(heading).includes(own))
    })
    expect(swapped.map(({ kind, code, heading }) => `${kind} ${code}: ${heading}`)).toEqual([])
  })

  it('give no search for a source, neither its link nor its name', () => {
    const searches = texts.filter(({ body }) => /\]\(https?:\/\/[^)\s]*(?:google|bing|duckduckgo)\.[^)\s]*\/search|google|link de căutare|căutare pe (?:portal|legislatie)/iu.test(body))
    expect(searches.map(({ kind, code }) => `${kind} ${code}`)).toEqual([])
  })

  it('speak to a reader of the page, not to whoever asked for the text', () => {
    const asides = [
      /din (?:cerere|întrebare)|cererea inițială|as requested|your (?:question|request)/iu,
      /nu (?:este|apare|face parte|se regăsește|există)[^.\n]{0,80} (?:în|din) (?:\*\*)?(?:clasificați|structura oficial|versiunea originală|documentele publice)[^.\n]{0,40}(?:oficial|original)/iu,
      /nu (?:este|a fost|a putut fi|au fost) identificat|nu (?:am|a fost|au fost) găsit/iu,
      /confuzie terminologică|["”]\**, nu \**["„]|probabil asociat|nivel de încredere/iu,
      /Cercetarea (?:nu a|a (?:relevat|revelat|evidențiat)|indică)|inițial presupus/iu,
      /(?:verificarea|validarea|confirmarea)(?: exactă| definitivă)? a (?:existenței|denumirii)|(?:verificarea|confirmarea) existenței (?:sale|și)/iu,
    ]
    const speaking = texts.flatMap(({ kind, code, body }) => asides.flatMap((aside) => (aside.exec(body) ? [`${kind} ${code}: ${aside.exec(body)?.[0]}`] : [])))
    expect(speaking).toEqual([])
  })

  it('never say that the code is not what the list names it', () => {
    const denied = texts.filter(({ kind, code, body }) => [...body.matchAll(/\bnu\b[^.\n„"”]{0,60}[„"”]([^„"”\n]+)[„"”]/giu)].some(([, name]) => fold(name) === NAMES[kind].get(code)))
    expect(denied.map(({ kind, code }) => `${kind} ${code}`)).toEqual([])
  })
})
