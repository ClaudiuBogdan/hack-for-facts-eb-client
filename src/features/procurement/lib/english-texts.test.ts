import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The Romanian texts are the source, so a text nobody translated reaches the
 * English pages in Romanian, and nothing else says so. The words below are the
 * same in both languages.
 */
const SAME_WORDS = ['e-licitatie.ro', 'e-licitatie', 'data.gov.ro', 'SEAP', 'SICAP', 'CUI', 'CPV', 'SIRUTA', 'UAT', 'XLSX', 'Context', 'Contract', 'lei', 'lot', 'plus', 'sector', 'Total']

/** The catalogue's texts the procurement feature uses, each by its id. */
function procurementTexts(locale: 'ro' | 'en'): ReadonlyMap<string, string> {
  const text = (block: string, field: 'msgid' | 'msgstr') => [...(new RegExp(`^${field} ((?:".*"\\n?)+)`, 'mu').exec(block)?.[1] ?? '').matchAll(/"((?:[^"\\]|\\.)*)"/gu)].map((match) => match[1]).join('')
  const blocks = readFileSync(`src/locales/${locale}/messages.po`, 'utf8').split('\n\n').filter((block) => /^#: src\/features\/procurement\//mu.test(block))
  return new Map(blocks.map((block) => [text(block, 'msgid'), text(block, 'msgstr')]))
}

/** Whether a text has words of its own: not only figures, names and the words both languages share. */
function hasOwnWords(text: string): boolean {
  const rest = SAME_WORDS.reduce((left, word) => left.replace(new RegExp(`(?<!\\p{L})${word.replace(/\./gu, '\\.')}(?!\\p{L})`, 'giu'), ' '), text.replace(/\{[^{}]*\}/gu, ' '))
  return /\p{L}{2}/u.test(rest)
}

describe('the English texts of the procurement pages', () => {
  it('are never the Romanian ones', () => {
    const romanian = procurementTexts('ro')
    const english = procurementTexts('en')
    expect(english.size).toBeGreaterThan(1000)
    const untranslated = [...english].filter(([id, text]) => (text || id) === (romanian.get(id) || id) && hasOwnWords(id)).map(([id]) => id)
    expect(untranslated).toEqual([])
  })

  it('say inhabitants on the institution’s page, whose population is counted by domicile, not residents', () => {
    const blocks = readFileSync('src/locales/en/messages.po', 'utf8').split('\n\n').filter((block) => /^#: src\/features\/procurement\/(components\/buyer|lib\/buyer-text)/mu.test(block) && /locuitor/iu.test(block))
    expect(blocks).toHaveLength(4)
    for (const block of blocks) {
      expect(block).toMatch(/inhabitant/iu)
      expect(block).not.toMatch(/resident/iu)
    }
    // The analysis page writes the same Romanian plural and counts residents: the context keeps the two apart, in the source as in the catalogue.
    const plural = blocks.find((block) => block.includes('{# de locuitori}'))
    const context = /^msgctxt "([^"]+)"/mu.exec(plural ?? '')?.[1]
    expect(context).toBeTruthy()
    expect(readFileSync('src/features/procurement/lib/buyer-text.ts', 'utf8')).toContain(`context: '${context}'`)
  })
})
