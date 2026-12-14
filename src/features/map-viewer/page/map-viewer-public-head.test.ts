import { describe, expect, it } from 'vitest'
import { setupI18n } from '@lingui/core'
import { buildPublicMapHead, publicMapHeadOf, PUBLIC_MAP_DESCRIPTION_MAX_LENGTH } from './map-viewer-public-head'

const translator = setupI18n({ locale: 'en', messages: { en: {} } })

const map = (overrides: Record<string, unknown> = {}) => ({ title: 'Published title', description: '', lastSnapshot: { config: { mapName: 'Saved name' } }, ...overrides })

describe('publicMapHeadOf', () => {
  it('names the map as the viewer does: its title (a rename in the hub changes only that), else the saved name', () => {
    expect(publicMapHeadOf(map())?.title).toBe('Published title')
    expect(publicMapHeadOf(map({ title: '  ' }))?.title).toBe('Saved name')
    // The server's name for a map nobody named is no title.
    expect(publicMapHeadOf(map({ title: 'Untitled map' }))?.title).toBe('Saved name')
    expect(publicMapHeadOf({ title: 'Untitled map', snapshot: { state: { mapName: 'Saved name' } } })?.title).toBe('Saved name')
  })

  it('writes the Markdown description as plain text, cut at a word before 155 characters', () => {
    const description = `## Cum se citește\n\nHarta arată **cheltuielile** primăriilor, [după INS](https://insse.ro). ${'Fiecare zonă adună membrii ei. '.repeat(10)}`
    const head = publicMapHeadOf(map({ description }))
    expect(head?.description).not.toMatch(/[#*[\]()]/u)
    expect(head?.description.startsWith('Cum se citește · Harta arată cheltuielile primăriilor, după INS.')).toBe(true)
    expect(head?.description.length).toBeLessThanOrEqual(PUBLIC_MAP_DESCRIPTION_MAX_LENGTH)
    expect(head?.description.endsWith('…')).toBe(true)
  })

  it('reads the API’s answer before decoding too (the browser loader’s), by the same rule', () => {
    const answer = { title: 'Published title', description: '**Bold** text', snapshot: { state: { mapName: 'Saved name' } } }
    expect(publicMapHeadOf(answer)).toEqual({ title: 'Published title', description: 'Bold text' })
    expect(publicMapHeadOf({ ...answer, title: '' })?.title).toBe('Saved name')
  })

  it('reads nothing that is not a map', () => {
    expect(publicMapHeadOf(undefined)).toBeUndefined()
    expect(publicMapHeadOf('map')).toBeUndefined()
  })
})

describe('buildPublicMapHead', () => {
  const build = (head: { title: string; description: string }, locale: 'ro' | 'en' = 'ro') =>
    buildPublicMapHead({ head, siteUrl: 'https://transparenta.eu/', publicId: '73dyMJXG1FLg', locale, translator })

  it('holds the map’s title, its description and one canonical without search parameters', () => {
    const head = build({ title: 'Cheltuieli pe zone', description: 'Harta arată cheltuielile.' })
    expect(head.meta).toContainEqual({ title: 'Cheltuieli pe zone — Transparenta.eu' })
    expect(head.meta).toContainEqual({ name: 'description', content: 'Harta arată cheltuielile.' })
    const image = 'https://transparenta.eu/maps/public/73dyMJXG1FLg/share-image?iv=1'
    expect(head.meta).toContainEqual({ property: 'og:image', content: image })
    expect(head.meta).toContainEqual({ name: 'twitter:image', content: image })
    expect(head.links.filter((link) => link.rel === 'canonical')).toEqual([{ rel: 'canonical', href: 'https://transparenta.eu/maps/public/73dyMJXG1FLg' }])
  })

  it('changes the image address with the public snapshot and language', () => {
    const head = publicMapHeadOf({ ...map(), lastSnapshot: { snapshotId: 'amas_example' } })!
    expect(build(head, 'en').meta).toContainEqual({
      property: 'og:image',
      content: 'https://transparenta.eu/maps/public/73dyMJXG1FLg/share-image?lang=en&v=amas_example&iv=1',
    })
  })

  it('falls back to a sentence of ours with no description, and to a generic title with no name', () => {
    const head = build({ title: '', description: '' })
    expect(head.meta).toContainEqual({ title: 'Public map — Transparenta.eu' })
    expect(head.meta).toContainEqual({ name: 'description', content: 'A public map on Transparenta.eu.' })
  })
})
