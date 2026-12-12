import fs from 'node:fs'
import { localeParts } from './locale-parts'

const { languages } = await localeParts()
for (const [locale, modules] of languages) {
  const directory = `src/locales/${locale}/parts`
  fs.mkdirSync(directory, { recursive: true })
  for (const [name, source] of Object.entries(modules)) fs.writeFileSync(`${directory}/${name}.js`, source)
}
