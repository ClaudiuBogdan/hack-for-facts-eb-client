import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHARE_CARDS, shareCardFor, shareCardMeta, type ShareCardId } from './share-cards'
import { SHARE_IMAGE_VERSIONS } from './share-image-version'

/** Every route of the site, by its id (`/companies/$cui`, `/parlament/_lists/voturi/`), as the router generated them. */
const ROUTES = [...readFileSync('src/routeTree.gen.ts', 'utf8').split('export interface FileRoutesById')[1]!.split('\n}')[0]!.matchAll(/^ {2}'(\/[^']*)': typeof/gmu)].map((match) => match[1]!)

const SECTIONS: Readonly<Record<string, ShareCardId>> = {
  parlament: 'parliament',
  alegeri: 'elections',
  procurement: 'procurement',
  achizitii: 'procurement',
  justice: 'justice',
  legislation: 'legislation',
  companies: 'companies',
  entities: 'institutions',
  'public-institutions': 'institutions',
  'entity-analytics': 'institutions',
  primarie: 'institutions',
  ngos: 'ngos',
  'public-enterprises': 'public-enterprises',
  ins: 'ins',
  map: 'map',
}
/** The first part of every other address: a page of the whole site, a reader's own tool, a topic without a card, a redirect. */
const GENERAL = [
  '', '$lang', 'admin', 'agent', 'ai', 'alerts', 'api', 'audit-reports', 'backend', 'budget-explorer', 'buget-national-2026', 'bugete-locale-2026', 'certificates', 'charts',
  'classifications', 'connect', 'cookie-policy', 'cookies', 'development', 'eurostat', 'eurostat_', 'intreprinderi-publice', 'investitii-publice', 'justitie', 'maps', 'mos-craciun',
  'national-budget', 'ong', 'ong_', 'pnrr', 'pnrr_', 'privacy', 'provocare', 'provocare_', 'research', 'settings', 'share', 'sign-in', 'sign-up', 'sitemap-{$file}',
  'sitemap.xml', 'studies', 'studii', 'terms', 'test-error', 'unsubscribe',
]

describe('the card of a page', () => {
  it('is its section’s, for every route of the site; a new section says here which card it takes', () => {
    expect(ROUTES.length).toBeGreaterThan(150)
    for (const id of ROUTES) {
      const first = id.split('/')[1]!
      const expected = SECTIONS[first] ?? (GENERAL.includes(first) ? 'general' : `no card chosen for /${first}`)
      expect(shareCardFor(id), id).toBe(expected)
    }
  })

  it('is matched on whole parts of the address, and the general one for anything else', () => {
    for (const id of ['__root__', '/', '/maps/public/$mapId', '/insula', '/mapa', '/constructor', '/__proto__/x', undefined]) expect(shareCardFor(id), id).toBe('general')
  })
})

describe('shareCardMeta', () => {
  const contentOf = (meta: ReturnType<typeof shareCardMeta>, key: string) => meta.filter((tag) => ('property' in tag ? tag.property : tag.name) === key).map((tag) => tag.content)

  it.each((Object.keys(SHARE_CARDS) as ShareCardId[]).flatMap((card) => (['ro', 'en'] as const).map((locale) => ({ card, locale }))))(
    '$card, $locale: names one existing picture, its size and its words, alike for every app',
    ({ card, locale }) => {
      const meta = shareCardMeta({ card, locale, siteUrl: 'https://transparenta.eu/' })
      const [image] = contentOf(meta, 'og:image')
      expect(image).toMatch(new RegExp(`^https://transparenta\\.eu/assets/images/share/${card}-${locale}\\.png\\?iv=\\d+$`, 'u'))
      expect(existsSync(`public${new URL(image!).pathname}`)).toBe(true)
      expect(contentOf(meta, 'twitter:image')).toEqual([image])
      expect(contentOf(meta, 'og:image:width')).toEqual(['1200'])
      expect(contentOf(meta, 'og:image:height')).toEqual(['630'])
      expect(contentOf(meta, 'twitter:card')).toEqual(['summary_large_image'])
      const [alt] = contentOf(meta, 'og:image:alt')
      // The no-break spaces are the drawing's; what is read aloud has plain ones.
      expect(alt).not.toMatch(/[\u00a0<>&]/u)
      for (const words of SHARE_CARDS[card][locale]) expect(alt).toContain(words.replace(/\u00a0/gu, ' '))
      expect(contentOf(meta, 'twitter:image:alt')).toEqual([alt])
    },
  )
})

describe('the version in a card’s address', () => {
  it('goes up when a picture changes: the apps and the CDN keep a picture by its address for up to a year', () => {
    const folder = 'public/assets/images/share'
    const hash = createHash('sha256')
    for (const file of readdirSync(folder).sort()) hash.update(file).update(readFileSync(`${folder}/${file}`))
    // Changed a card? Raise SHARE_IMAGE_VERSIONS.card, then write the new pair here.
    expect({ version: SHARE_IMAGE_VERSIONS.card, pictures: hash.digest('hex').slice(0, 16) }).toEqual({ version: 2, pictures: '124a9169bf4c5b8e' })
  })
})
