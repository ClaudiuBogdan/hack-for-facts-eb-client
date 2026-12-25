import { describe, expect, it } from 'vitest'
import { buildRouteHead, clampDescription, DESCRIPTION_MAX_LENGTH, describeTitled, localizedPageUrl } from './page-head'

const BASE = {
  siteUrl: 'https://transparenta.eu',
  path: '/entities/4267117',
  title: 'Municipiul Bucuresti — Buget 2025 — Transparenta.eu',
  description: 'Execuția bugetară.',
} as const

describe('localizedPageUrl', () => {
  it('is the bare path in Romanian and ?lang=en in English, never anything else', () => {
    expect(localizedPageUrl({ siteUrl: 'https://transparenta.eu/', path: '/x', locale: 'ro' })).toBe('https://transparenta.eu/x')
    expect(localizedPageUrl({ siteUrl: 'https://transparenta.eu', path: '/x', locale: 'en' })).toBe('https://transparenta.eu/x?lang=en')
  })

  it('adds lang=en after a page whose address is a list tab (gsc-duplicates-20261207)', () => {
    expect(localizedPageUrl({ siteUrl: 'https://transparenta.eu', path: '/parlament?tab=voturi', locale: 'en' })).toBe('https://transparenta.eu/parlament?tab=voturi&lang=en')
    expect(localizedPageUrl({ siteUrl: 'https://transparenta.eu', path: '/parlament?tab=voturi', locale: 'ro' })).toBe('https://transparenta.eu/parlament?tab=voturi')
  })
})

describe('clampDescription', () => {
  it('keeps a short text and collapses its whitespace', () => {
    expect(clampDescription('  a\n b  ')).toBe('a b')
  })

  it('cuts a long text at a word, under the limit, with an ellipsis', () => {
    const text = 'cuvânt '.repeat(40)
    const clamped = clampDescription(text)
    expect(clamped.length).toBeLessThanOrEqual(160)
    expect(clamped.endsWith('cuvânt…')).toBe(true)
  })
})

describe('describeTitled', () => {
  const buyer = 'COMPANIA NAŢIONALĂ DE ADMINISTRARE A INFRASTRUCTURII RUTIERE S.A.'
  const say = (title: string) => `${title}: contractul atribuit de ${buyer}, din SEAP — cui, cu cât și când.`
  const sayShort = (title: string) => `${title}: contractul atribuit de ${buyer}, din SEAP.`

  it('says the whole sentence where it fits', () => {
    expect(describeTitled('Un drum', say, sayShort)).toBe(say('Un drum'))
  })

  it('cuts the title at a word, never what is said of it', () => {
    const description = describeTitled('Proiectarea și execuția Autostrăzii Brașov – Târgu Mureș – Cluj – Oradea, Secțiunea 3B', say, sayShort)
    expect(description).toMatch(/^Proiectarea și execuția [^…]+…: contractul atribuit de COMPANIA .+ S\.A\., din SEAP\.$/u)
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX_LENGTH)
    expect(clampDescription(description)).toBe(description)
  })
})

describe('buildRouteHead', () => {
  it('gives an indexed page robots, one canonical, og:url and the three language alternates', () => {
    const head = buildRouteHead({ ...BASE, locale: 'ro', indexable: true })

    expect(head.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(head.meta).toContainEqual({ property: 'og:url', content: 'https://transparenta.eu/entities/4267117' })
    expect(head.meta).toContainEqual({ property: 'og:locale', content: 'ro_RO' })
    expect(head.meta).toContainEqual({ property: 'og:locale:alternate', content: 'en_US' })
    expect(head.links.filter((link) => link.rel === 'canonical')).toHaveLength(1)
    expect(head.links.map((link) => link.hrefLang).filter(Boolean)).toEqual(['ro', 'en', 'x-default'])
  })

  it('says where an indexed page stands: the pages above it, then itself, each in the page’s language', () => {
    const breadcrumb = { above: [{ name: 'Home', path: '/' }, { name: 'Elections', path: '/alegeri' }], name: 'Cluj-Napoca' }
    const trailOf = (head: ReturnType<typeof buildRouteHead>) => head.scripts.map((script) => JSON.parse(script.children) as unknown)
    const place = { ...BASE, path: '/alegeri/loc/54975', breadcrumb }

    expect(trailOf(buildRouteHead({ ...place, locale: 'en', indexable: true }))).toEqual([
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://transparenta.eu/?lang=en' },
          { '@type': 'ListItem', position: 2, name: 'Elections', item: 'https://transparenta.eu/alegeri?lang=en' },
          { '@type': 'ListItem', position: 3, name: 'Cluj-Napoca', item: 'https://transparenta.eu/alegeri/loc/54975?lang=en' },
        ],
      },
    ])
    expect(trailOf(buildRouteHead({ ...place, locale: 'ro', indexable: false }))).toEqual([])

    // Where the language is in the path, a level's path carries it.
    const lesson = buildRouteHead({
      ...BASE,
      locale: 'en',
      indexable: true,
      languagePaths: { ro: '/ro/learning/a/b', en: '/en/learning/a/b' },
      breadcrumb: { above: [{ name: 'A', path: '/en/learning/a' }], name: 'B' },
    })
    expect(trailOf(lesson)).toMatchObject([{ itemListElement: [{ item: 'https://transparenta.eu/en/learning/a' }, { item: 'https://transparenta.eu/en/learning/a/b' }] }])
  })

  it('names nothing for a page kept out of the index', () => {
    const head = buildRouteHead({ ...BASE, locale: 'en', indexable: false })

    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(head.links).toEqual([])
    expect(head.meta.some((entry) => entry.property === 'og:url' || entry.property === 'og:locale:alternate')).toBe(false)
  })

  it('can leave out every social tag, so a link preview keeps the site defaults', () => {
    const head = buildRouteHead({ ...BASE, locale: 'ro', indexable: false, social: false, image: { url: 'https://transparenta.eu/x.png', alt: 'x' } })

    expect(head.meta.some((entry) => entry.property?.startsWith('og:') || entry.name?.startsWith('twitter:'))).toBe(false)
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
  })

  it('can leave out language alternates for a page that exists in one language', () => {
    const head = buildRouteHead({ ...BASE, locale: 'ro', indexable: true, languageAlternates: false })

    expect(head.links).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/entities/4267117' }])
  })

  it('sets every image tag the root sets, so none of the site defaults survives', () => {
    const head = buildRouteHead({
      ...BASE,
      locale: 'ro',
      indexable: true,
      image: { url: 'https://transparenta.eu/i.png', alt: 'Bugetul', width: 1200, height: 630 },
    })

    for (const key of ['og:image', 'og:image:alt', 'og:image:width', 'og:image:height']) {
      expect(head.meta.some((entry) => entry.property === key)).toBe(true)
    }
    for (const key of ['twitter:image', 'twitter:image:alt', 'twitter:card']) {
      expect(head.meta.some((entry) => entry.name === key)).toBe(true)
    }
  })

  it('writes JSON-LD that cannot close its script tag', () => {
    const head = buildRouteHead({ ...BASE, locale: 'ro', indexable: true, jsonLd: [{ name: '</script><b>' }] })

    expect(head.scripts).toHaveLength(1)
    expect(head.scripts[0]?.children).not.toContain('<')
    expect(JSON.parse(head.scripts[0]?.children ?? '{}')).toEqual({ name: '</script><b>' })
  })
})

describe('buildRouteHead with a path per language (GSC-001 A2)', () => {
  it('names the page in its own language’s path and both paths as alternates', () => {
    const head = buildRouteHead({
      siteUrl: 'https://transparenta.eu',
      path: '/en/learning/basics',
      locale: 'en',
      title: 'Basics — Transparenta.eu',
      description: 'A path.',
      indexable: true,
      languagePaths: { ro: '/ro/learning/basics', en: '/en/learning/basics' },
    })
    expect(head.links).toContainEqual({ rel: 'canonical', href: 'https://transparenta.eu/en/learning/basics' })
    expect(head.links).toContainEqual({ rel: 'alternate', hrefLang: 'ro', href: 'https://transparenta.eu/ro/learning/basics' })
    expect(head.links).toContainEqual({ rel: 'alternate', hrefLang: 'en', href: 'https://transparenta.eu/en/learning/basics' })
    expect(head.links).toContainEqual({ rel: 'alternate', hrefLang: 'x-default', href: 'https://transparenta.eu/ro/learning/basics' })
    expect(head.links.map((link) => link.href).join(' ')).not.toContain('lang=en')
  })
})
