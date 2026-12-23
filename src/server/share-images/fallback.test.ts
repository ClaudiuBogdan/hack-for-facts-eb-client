// The picture of a kind with no card to give: its own asset when the template names one, the general picture otherwise.
import { readFile } from 'node:fs/promises'
import { describe, expect, it, vi } from 'vitest'
import { handleEntityShareImageRequest } from '../handlers/entity-share-image'
import { handlePnrrShareImageRequest } from '../handlers/pnrr-share-image'
import { handleCompanyShareImageRequest } from './company-route'
import { handleInsDatasetShareImageRequest } from './ins-dataset-route'
import { handleLegalActShareImageRequest } from './legal-act-route'
import { handleMapShareImage } from './map-route'
import { staticImage } from './service'

/** Two files that are no card, standing in for a section card in each language. */
const SECTION = { ro: 'logo.png', en: 'favicon.png' } as const

vi.mock('./registry', async (importOriginal) => {
  const { templates } = await importOriginal<typeof import('./registry')>()
  return { templates: Object.fromEntries(Object.entries(templates).map(([id, template]) => [id, { ...template, fallback: { ro: 'logo.png', en: 'favicon.png' } }])) }
})

const at = (path: string) => new Request(`https://example.test/${path}`)
const bytesOf = async (response: Response) => Buffer.from(await response.arrayBuffer())

describe('the fallback picture of a kind', () => {
  it('is the general picture for a kind that names none', async () => {
    expect((await bytesOf(await staticImage(at('share-image.png')))).equals(await readFile('public/assets/images/share-image.png'))).toBe(true)
  })

  it('is the kind\'s own asset in the language of the address', async () => {
    const template = { id: 'section', fallback: SECTION }
    expect((await bytesOf(await staticImage(at('share-image.png'), template))).equals(await readFile('public/logo.png'))).toBe(true)
    expect((await bytesOf(await staticImage(at('share-image.png?lang=en'), template))).equals(await readFile('public/favicon.png'))).toBe(true)
  })

  it('is the general picture when the kind\'s own asset cannot be read', async () => {
    const missing = { id: 'section', fallback: { ro: 'assets/images/no-such-card.png', en: 'assets/images/no-such-card.png' } }
    const response = await staticImage(at('share-image.png'), missing)
    expect(response.status).toBe(200)
    expect((await bytesOf(response)).equals(await readFile('public/assets/images/share-image.png'))).toBe(true)
  })

  it.each([
    ['company', () => handleCompanyShareImageRequest(at('x'), 'no-code'), () => handleCompanyShareImageRequest(at('x'), '12345678', async () => null)],
    ['legal-act', () => handleLegalActShareImageRequest(at('x'), 'no-id'), () => handleLegalActShareImageRequest(at('x'), '103524', async () => null)],
    ['ins-dataset', () => handleInsDatasetShareImageRequest(at('x'), 'no-code!'), () => handleInsDatasetShareImageRequest(at('x'), 'POP107D', async () => null)],
    ['pnrr', () => handlePnrrShareImageRequest(at('x?release=bad%2Fid')), () => handlePnrrShareImageRequest(at('x'), { readFacts: async () => null })],
    ['entity', () => handleEntityShareImageRequest({ request: at('x'), cui: 'no-code' }), () => handleEntityShareImageRequest({ request: at('x?iv=0'), cui: '4305857' })],
    ['map', () => handleMapShareImage(at('x'), 'no-id'), () => handleMapShareImage(at('x?iv=0'), 'abcdefghijkl')],
  ])('is given by the %s route, for an address it refuses and for a card it cannot give', async (_, refused, closed) => {
    const section = await readFile('public/logo.png')
    expect((await bytesOf(await refused())).equals(section)).toBe(true)
    expect((await bytesOf(await closed())).equals(section)).toBe(true)
  })
})
