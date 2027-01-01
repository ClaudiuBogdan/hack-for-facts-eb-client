/**
 * Integration tests for the NGO registry's advanced filters in an address, `/ngos/registry?activity=active`: the
 * server renders the same document with and without them, and a visitor who is not signed in gets the plain list with
 * one sentence about the link.
 *
 * The server's read comes from tests/fixtures/ssr-api (TEST-001), recorded from the dev API on 28 December 2026 with
 * SSR_API_MODE=record: the one entry of the organisation the profile's tests use.
 */
import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'

const PLAIN = '/ngos/registry?registryNumber=24238%2FA%2F2017'
const ADVANCED = '&cui=12345678&locality=Turda&income=zero&trend=rising&activity=active%2Cunclear&relation=labc&groups=hidden'
const SENTENCE = 'Unele filtre din acest link nu au fost aplicate.'

/** A document without what every render writes anew: its clock readings. */
const still = (html: string): string => html.replace(/\b1[78]\d{11}\b/gu, 'NOW')

test.describe('NGO registry, advanced filters in the address', () => {
  test('gives the same document, and the same caching, with and without them', async ({ request }) => {
    const plain = await request.get(PLAIN)
    const advanced = await request.get(PLAIN + ADVANCED, { maxRedirects: 0 })
    expect(advanced.status()).toBe(200)
    expect(advanced.headers()['cache-control']).toBe(plain.headers()['cache-control'])
    const html = still(await advanced.text())
    expect(html).toBe(still(await plain.text()))
    expect(html).not.toContain(SENTENCE)
  })

  test('says to a visitor who is not signed in that some filters were not applied, and asks the API nothing', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (sent) => {
      if (/finder/iu.test(sent.postData() ?? '')) asked.push(sent.url())
    })
    await page.goto(PLAIN + ADVANCED)
    await waitForHydration(page)
    await expect(page.getByText(SENTENCE)).toBeVisible({ timeout: 30000 })
    await expect(page.getByRole('button', { name: 'Exportă CSV' })).toHaveCount(0)

    await page.goto(`${PLAIN}&utm_source=scrisoare`)
    await waitForHydration(page)
    await expect(page.getByRole('tab', { name: 'Înregistrări' })).toBeVisible({ timeout: 30000 })
    await expect(page.getByText(SENTENCE)).toHaveCount(0)
    expect(asked).toEqual([])
  })
})

test.describe('NGO registry on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('keeps both the words typed and the filter tapped right after them', async ({ page }) => {
    // Only the address matters here: the new questions' reads are refused.
    await page.route('**/graphql', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }))
    await page.goto(PLAIN)
    await waitForHydration(page)
    await page.getByRole('button', { name: /^Filtre/u }).first().tap()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('Numele conține').tap()
    await page.keyboard.type('sport')
    await sheet.getByRole('button', { name: 'Fundații' }).tap()
    const asked = () => {
      const { searchParams } = new URL(page.url())
      return [searchParams.get('q'), searchParams.get('category')]
    }
    await expect.poll(asked).toEqual(['sport', 'foundation'])

    // The number the address came with gives its place back to the field.
    await sheet.getByRole('button', { name: 'Scoate 24238/A/2017' }).tap()
    await sheet.getByLabel('Numărul de registru').tap()
    await page.keyboard.type('5/A/2020')
    await sheet.getByRole('button', { name: 'Șterge tot' }).tap()
    await expect.poll(() => new URL(page.url()).search).toBe('')
  })
})
