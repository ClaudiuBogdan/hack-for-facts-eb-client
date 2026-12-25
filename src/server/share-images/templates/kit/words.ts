import { fitted, type Fitted } from './kit'

/** The first of several texts that stands whole in the room, else the last one, cut at a word. */
export function firstWhole(texts: readonly string[], room: Omit<Parameters<typeof fitted>[0], 'text'>): Fitted {
  const set = texts.map((text) => ({ text, words: fitted({ text, ...room }) }))
  return (set.find(({ text, words }) => words.lines.join(' ') === text) ?? set[set.length - 1]!).words
}
