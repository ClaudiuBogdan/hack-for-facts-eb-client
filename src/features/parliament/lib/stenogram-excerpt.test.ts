import { describe, expect, it } from 'vitest'
import { excerptParts } from './stenogram-excerpt'

/** The offsets of each word, in the order given. */
function excerpt(text: string, words: readonly string[]) {
  let from = 0
  const matches = words.map((word) => {
    const start = text.indexOf(word, from)
    from = start + word.length
    return { start, end: from }
  })
  return { text, matches }
}
const marked = (value: Parameters<typeof excerptParts>[0]) =>
  excerptParts(value)
    .filter((part) => part.marked)
    .map((part) => part.text)
const joined = (value: Parameters<typeof excerptParts>[0]) =>
  excerptParts(value)
    .map((part) => part.text)
    .join('')

describe('excerptParts', () => {
  it('marks the searched words and leaves the function words alone, cedilla spelling too', () => {
    const value = excerpt('Banii pentru primării şi descentralizare.', ['Banii', 'pentru', 'primării', 'şi', 'descentralizare'])
    expect(marked(value)).toEqual(['Banii', 'primării', 'descentralizare'])
    expect(joined(value)).toBe(value.text)
  })

  it('marks a function word when nothing else matched', () => {
    expect(marked(excerpt('Legea și bugetul.', ['și']))).toEqual(['și'])
  })

  it('prints the text once and whole when offsets overlap, are out of order or run past the end', () => {
    const text = 'Bugetul local'
    const value = {
      text,
      matches: [
        { start: 8, end: 13 },
        { start: 0, end: 7 },
        { start: 3, end: 9 },
        { start: 10, end: 99 },
        { start: 5, end: 5 },
      ],
    }
    expect(joined(value)).toBe(text)
    expect(marked(value)).toEqual(['Bugetul', 'local'])
  })

  it('is one unmarked part with no match, and nothing for no text', () => {
    expect(excerptParts({ text: 'Bugetul', matches: [] })).toEqual([{ text: 'Bugetul', marked: false }])
    expect(excerptParts({ text: '', matches: [] })).toEqual([])
  })
})
