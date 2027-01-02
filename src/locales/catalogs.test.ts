import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The source locale is `en`, so a Romanian entry left empty falls back to the
 * English catalog's text: where `en` carries a translation, the Romanian UI
 * would show English. Every such entry carries its Romanian text (the msgid).
 */

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8')

/** Each entry's msgid and msgstr, multi-line strings joined. */
function entries(path: string): ReadonlyMap<string, string> {
  const text = read(path)
  const join = (block: string) => [...block.matchAll(/"((?:[^"\\]|\\.)*)"/gu)].map((match) => match[1]).join('')
  const found = new Map<string, string>()
  for (const match of text.matchAll(/^msgid ("(?:[^"\\]|\\.)*"(?:\n"(?:[^"\\]|\\.)*")*)\nmsgstr ("(?:[^"\\]|\\.)*"(?:\n"(?:[^"\\]|\\.)*")*)/gmu)) {
    found.set(join(match[1]!), join(match[2]!))
  }
  return found
}

describe.each(['messages', 'admin', 'pnrr', 'proposal'])('the %s catalogs', (catalog) => {
  it('leave no Romanian entry empty where the English one is translated', () => {
    const ro = entries(`./ro/${catalog}.po`)
    const en = entries(`./en/${catalog}.po`)
    expect(ro.size).toBeGreaterThan(0)
    const english = [...ro].filter(([id, text]) => id !== '' && text === '' && ![undefined, '', id].includes(en.get(id))).map(([id]) => id)
    expect(english).toEqual([])
  })
})

it('say the budget map in English, never in its Romanian source', () => {
  const ids = new Set(read('./en/messages.po').split('\n\n').filter((block) => /^#: src\/features\/budget-map\//mu.test(block)).map((block) => /^msgid "(.*)"$/mu.exec(block)?.[1]))
  const romanian = [...entries('./en/messages.po')].filter(([id, english]) => ids.has(id) && /[ăâîșț]/iu.test(id) && ['', id].includes(english)).map(([id]) => id)
  expect(ids.size).toBeGreaterThan(0)
  expect(romanian).toEqual([])
})
