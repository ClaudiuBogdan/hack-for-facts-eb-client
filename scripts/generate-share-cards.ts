#!/usr/bin/env node
/**
 * Draws the ready-made share cards (`src/lib/share-cards.ts`), Romanian and English, into `public/assets/images/share/`,
 * with the site's own engine, and writes the Romanian general card to the old address `share-image.png` too.
 *
 *   yarn share:cards
 *
 * Run it when a card's words or drawing change, and raise `SHARE_IMAGE_VERSIONS.card` (`src/lib/share-image-version.ts`),
 * so that the chat apps read the new picture.
 *
 * Options:
 *   --out   another folder for all the files (a proof), from the repository root
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createElement } from 'react'
import { SHARE_CARDS, type ShareCardId } from '../src/lib/share-cards'
import { GeneralCard } from '../src/server/share-images/templates/general-card'
import { drawCard } from '../src/server/share-images/templates/kit/draw'
import { SectionCard } from '../src/server/share-images/templates/section-card'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { values: args } = parseArgs({ options: { out: { type: 'string' } } })
const images = args.out ? resolve(ROOT, args.out) : resolve(ROOT, 'public/assets/images')

async function main() {
  const logo = `data:image/png;base64,${(await readFile(resolve(ROOT, 'public/logo.png'))).toString('base64')}`
  await mkdir(resolve(images, 'share'), { recursive: true })
  for (const id of Object.keys(SHARE_CARDS) as ShareCardId[]) {
    for (const locale of ['ro', 'en'] as const) {
      const { png } = await drawCard(id === 'general' ? createElement(GeneralCard, { locale, logo }) : createElement(SectionCard, { section: id, locale, logo }))
      await writeFile(resolve(images, 'share', `${id}-${locale}.png`), png)
      if (id === 'general' && locale === 'ro') await writeFile(resolve(images, 'share-image.png'), png)
      console.log(`${`${id}-${locale}`.padEnd(24)} ${(png.length / 1000).toFixed(0).padStart(4)} kB`)
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
