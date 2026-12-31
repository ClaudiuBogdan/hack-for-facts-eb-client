import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import economic from '@/assets/economic-classifications-general-en.json'
import functional from '@/assets/functional-classifications-general-en.json'
import { analyticsFilterSchema } from './analytics-filter-search'

/**
 * The examples an assistant copies from the published parameters (`/ai/entities-parameters.json`): each code must be the
 * one the site's own classification gives that name. Until 31 December 2026 they taught 70 for education (it is housing).
 */
function namesOf(tree: unknown, found = new Map<string, string>()): Map<string, string> {
  if (typeof tree !== 'object' || tree === null) return found
  const { code, description, name } = tree as { readonly code?: unknown; readonly description?: unknown; readonly name?: unknown }
  if (code !== undefined && (description ?? name) !== undefined) found.set(String(code), String(description ?? name).toLowerCase())
  Object.values(tree).forEach((child) => namesOf(child, found))
  return found
}
const NAMES = { functional: namesOf(functional), economic: namesOf(economic) }

type Property = { readonly description?: string; readonly properties?: Readonly<Record<string, Property>> }
const schema = z.toJSONSchema(analyticsFilterSchema.schema(), { io: 'input', unrepresentable: 'any' }) as Property
const included = schema.properties!
const excluded = included['exclude']!

/** What each description says of a code, where it says it, and the classification's own name for it (of a paragraph, its article's). */
const SAID: readonly (readonly [text: string, kind: keyof typeof NAMES, code: string, words: string, name: RegExp])[] = [
  [included['functional_codes']!.description!, 'functional', '65.03.02', '["65.03.02"] for primary education', /primary education/u],
  [included['functional_codes']!.description!, 'functional', '65', '65=Education', /^education$/u],
  [included['functional_codes']!.description!, 'functional', '66', '66=Health', /^health$/u],
  [included['functional_codes']!.description!, 'functional', '68', '68=Insurance and social assistance', /^insurance and social assistance$/u],
  [included['functional_codes']!.description!, 'functional', '84', '84=Transport', /^transport$/u],
  [included['functional_prefixes']!.description!, 'functional', '65', '["65"] includes ALL education', /^education$/u],
  [included['functional_prefixes']!.description!, 'functional', '65.03', '65.03 preschool and primary', /preschool and primary/u],
  [included['functional_prefixes']!.description!, 'functional', '65.04', '65.04 secondary', /^secondary/u],
  [included['functional_prefixes']!.description!, 'functional', '65.06', '65.06 higher', /^higher/u],
  [included['functional_prefixes']!.description!, 'functional', '66', '["66"] for all health', /^health$/u],
  [included['functional_prefixes']!.description!, 'functional', '84', '["84"] for all transport', /^transport$/u],
  [included['economic_codes']!.description!, 'economic', '10.01.01', '["10.01.01"] for base salaries', /^salary expenses/u],
  [included['economic_prefixes']!.description!, 'economic', '10', '["10"] for ALL personnel expenses', /^personnel/u],
  [included['economic_prefixes']!.description!, 'economic', '20', '["20"] for goods and services', /^goods and services$/u],
  [included['economic_prefixes']!.description!, 'economic', '71', '["71"] for non-financial assets', /^non-financial assets/u],
  [included['economic_prefixes']!.description!, 'economic', '10', '"personnel expenses in education": functional_prefixes=["65"] + economic_prefixes=["10"]', /^personnel/u],
  [included['economic_prefixes']!.description!, 'functional', '65', '"personnel expenses in education": functional_prefixes=["65"]', /^education$/u],
  [excluded.properties!['functional_codes']!.description!, 'functional', '65.03.02', 'exclude primary education (65.03.02)', /primary education/u],
  [excluded.properties!['functional_codes']!.description!, 'functional', '65', 'all education (65)', /^education$/u],
  [excluded.properties!['functional_prefixes']!.description!, 'functional', '65', 'except education by setting exclude.functional_prefixes=["65"]', /^education$/u],
  [excluded.properties!['economic_prefixes']!.description!, 'economic', '10', 'except personnel by setting exclude.economic_prefixes=["10"]', /^personnel/u],
  [excluded.description!, 'functional', '65.06', 'exclude.functional_prefixes=["65.06"] gives "all education except higher education"', /^higher education$/u],
  [excluded.description!, 'functional', '65', 'include functional_prefixes=["65"]', /^education$/u],
]

describe('the classification codes in the filter’s descriptions', () => {
  it.each(SAID)('no. %# says what the classification says', (text, kind, code, words, name) => {
    expect(text).toContain(words)
    expect(NAMES[kind].get(code.split('.').slice(0, 2).join('.')), `${kind} ${code}`).toMatch(name)
  })

  it('hold no code that the list above does not check', () => {
    for (const text of new Set(SAID.map(([said]) => said))) {
      const written = [...text.matchAll(/(?<![\d.])\d{2}(?:\.\d{2})+(?![\d.])|(?<=")\d{2}(?=")|(?<![\d.])\d{2}(?==)|(?<=\()\d{2}(?=\))/gu)].map(([code]) => code)
      expect(new Set(written), text.slice(0, 60)).toEqual(new Set([...written].filter((code) => SAID.some(([said, , checked]) => said === text && checked === code))))
      expect(written.length).toBeGreaterThan(0)
    }
  })

  it('shows each filter by its own key', () => {
    expect(excluded.properties!['functional_codes']!.description).toContain('exclude.functional_codes=["65.03.02"]')
    expect(excluded.properties!['functional_prefixes']!.description).toContain('exclude.functional_prefixes=["65"]')
  })
})
