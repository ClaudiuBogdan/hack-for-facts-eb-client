import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const sources = ['src/components/charts', 'src/routes/charts'].flatMap((folder) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\./.test(file))
    .map((file) => ({ file: join(folder, file), text: readFileSync(join(folder, file), 'utf8') })),
)

/** A message a reader sees for a moment is easy to miss: about thirty of them stayed in English on the Romanian page. */
describe('the messages of the chart pages', () => {
  it('go through the translation', () => {
    expect(sources.length).toBeGreaterThan(50)
    const plain = sources.flatMap(({ file, text }) =>
      [...text.matchAll(/toast(?:\.\w+)?\((?![^\n]*t`)[^\n]*["'`][A-Z][a-z]+[^\n]*|description:\s*["'`][A-Z][^\n]*/g)].map((match) => `${file}: ${match[0].slice(0, 80)}`),
    )
    expect(plain).toEqual([])
  })

  it.each(['ro', 'en'])('have their words in the %s texts', (locale) => {
    const catalogue = new Map([...readFileSync(`src/locales/${locale}/messages.po`, 'utf8').matchAll(/^msgid "(.+)"\nmsgstr "(.*)"$/gm)].map((match) => [match[1], match[2]]))
    // Every text whose id can be read off the source: `t` and `Trans` with plain names at most.
    const said = sources.flatMap(({ text }) => [
      ...[...text.matchAll(/(?<![\w$])t`([^`]+)`/g)].map((match) => match[1].replace(/\$\{/g, '{')),
      ...[...text.matchAll(/<Trans>([^<]+)<\/Trans>/g)].map((match) => match[1].replace(/^\s*\n\s*|\s*\n\s*$/g, '').replace(/\s*\n\s*/g, ' ')),
    ]).filter((id) => !/\{[^}]*\W[^}]*\}/.test(id)).map((id) => id.replace(/"/g, '\\"'))
    expect(said.length).toBeGreaterThan(500)
    expect(said.filter((id) => !catalogue.get(id))).toEqual([])
  })
})
