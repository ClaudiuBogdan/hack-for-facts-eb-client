/**
 * Integration tests for the elections place page (`/alegeri/loc/<SIRUTA>`). The page renders on the server from the
 * recorded answers (tests/fixtures/ssr-api; record with SSR_API_MODE=record): the place's identity, its turnout and,
 * of each ballot, who received the most votes here, as the ballot prints them (docs/design/elections/pages.md). The rest of
 * a ballot is the browser's read. A recording holds stand-ins for names (tests/utils/ssr-api/redact.mjs). The tests
 * hold the page to its rules: each place is its own page, the server's HTML names the first place of a ballot and
 * nobody else on it, an unknown place is a 404, and the search's CUI lands on it.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'

/**
 * The surnames on the 2025, 2024 and 2019 ballots, and Cluj-Napoca's mayors. A recording holds none of them, so one
 * in the server's HTML would not come from a ballot the page read.
 */
const NAMES = /nicu[sș]or|simion|ponta|lasconi|antonescu|georgescu|iohannis|dăncilă|boc\b|s[aă]rma[sș]/iu

/** The recorder's stand-ins for a person's name: a candidate, and an independent's own label. */
const PERSON = /candidat exemplu|~independent/iu

/** The votes of those others on two ballots of Cluj-Napoca, as whole numbers: a time stamp in the HTML can hold the same digits. */
const OTHERS_VOTES = /(?<!\d)(?:22\.?976|17\.?705|37\.?017|11\.?766)(?!\d)/u

/** What the server's HTML says of each ballot: who received the most votes here. */
const firstPlaces = (html: string) => [...html.matchAll(/data-testid="loc-primul">([^<]*)</gu)].map(([, said]) => said ?? '')

/**
 * A person stands in the HTML only as a first place: once in the ballot's sentence and once in the data the browser
 * takes over. A list's first place is the list, with nobody from inside it.
 */
function expectOnlyFirstPlaces(html: string) {
  const said = firstPlaces(html)
  const people = said.filter((sentence) => PERSON.test(sentence))
  expect(people.length).toBeGreaterThan(0)
  expect(html.match(new RegExp(PERSON.source, 'giu'))).toHaveLength(2 * people.length)
  const lists = said.filter((sentence) => sentence.includes(': lista '))
  expect(lists.length).toBeGreaterThan(0)
  for (const sentence of lists) expect(sentence).not.toMatch(PERSON)
}

test.describe('Elections place page', () => {
  test('each place is its own page; the server names the first place of a ballot and nobody else on it', async ({ page }) => {
    const cluj = await page.request.get('/alegeri/loc/54975')
    expect(cluj.status()).toBe(200)
    const clujHtml = await cluj.text()
    expect(clujHtml).toContain('Municipiul Cluj-Napoca')
    expect(clujHtml).toContain('Au votat la alegerile locale')
    expect(clujHtml).not.toMatch(NAMES)
    // The first place as the ballot prints it: a mayor with the party, a council's list by its name.
    expect(firstPlaces(clujHtml)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^9 iunie 2024: Candidat Exemplu · PNL a primit cele mai multe voturi aici, 42,5/u),
        expect.stringMatching(/^9 iunie 2024: lista PNL a primit cele mai multe voturi aici, 32,4/u),
      ]),
    )
    expectOnlyFirstPlaces(clujHtml)
    // Nobody else on a ballot, by label or by votes. In the recording the 2024 council's second and third are an
    // alliance's list (22.976 votes) and UDMR (17.705); the 2024 mayor's are an independent (37.017) and UDMR (11.766).
    for (const other of [/dreapta unită/iu, /maghiar|UDMR/iu, OTHERS_VOTES]) expect(clujHtml).not.toMatch(other)
    // No vote row in any form: a competitor would show one.
    expect(clujHtml).not.toContain('competitor')
    expect(clujHtml.match(/<link rel="canonical" href="[^"]*"/gu) ?? []).toEqual([expect.stringMatching(/\/alegeri\/loc\/54975"$/u)])

    const sanger = await (await page.request.get('/alegeri/loc/119386')).text()
    expect(sanger).toContain('Sânger')
    expect(sanger).not.toMatch(NAMES)
    expect(sanger).not.toContain('Municipiul Cluj-Napoca')
    // In this recording the second and the third of a mayor's or a president's ballot carry a candidate as well.
    expectOnlyFirstPlaces(sanger)
    // Indexed, titled with its county (many communes share a name), its breadcrumb in JSON-LD.
    expect(sanger).toMatch(/<title>Sânger \(Mureș\) — Alegeri — Transparenta\.eu<\/title>/u)
    expect(sanger).toContain('content="index,follow"')
    expect(sanger).toContain('"BreadcrumbList"')
  })

  test('an address that is no place answers 404', async ({ page }) => {
    expect((await page.request.get('/alegeri/loc/9999999')).status()).toBe(404)
    expect((await page.request.get('/alegeri/loc/abc')).status()).toBe(404)
  })

  test('the rest of a ballot is read in the browser, each race linked to its page', async ({ page }) => {
    const asked: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'POST' || !request.url().includes('graphql')) return
      const name = /\bquery\s+(\w+)/u.exec((request.postDataJSON() as { query?: string } | null)?.query ?? '')?.[1]
      if (name) asked.push(name)
    })
    await page.goto('/alegeri/loc/54975')
    await waitForPageReady(page)
    await expect.poll(() => asked).toContain('ElectionsPlacePageBallots')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Municipiul Cluj-Napoca')
    await expect(page.getByRole('navigation', { name: 'Secțiunile paginii' }).getByRole('link')).toHaveText(['Primăria', 'Consiliile', 'Parlament', 'Președinte', 'Europarlamentare', 'Referendumuri', 'Prezența'])
    const mayors = page.getByTestId('loc-primaria')
    await expect(mayors.getByRole('region', { name: 'Primar, 2024' }).getByRole('listitem').first()).toBeVisible()
    await expect(mayors.getByRole('link', { name: 'Toate voturile, pe pagina cursei' }).first()).toHaveAttribute('href', /^\/alegeri\/contest\/ro%3Alocal%3A2024/u)
    await expect(mayors.getByRole('region', { name: 'Primar, 2024' })).toContainText('Candidat Exemplu')
    const question = page.getByRole('region', { name: 'Referendum național · 26 mai 2019 · întrebarea 2' })
    await expect(question).toContainText('Întrebarea exemplu?')
    await expect(question).toContainText('0 voturi')
    expect(asked.filter(name => name === 'ElectionsPlacePageBallotsReferendums')).toHaveLength(1)
    await expect(page.getByTestId('loc-prezenta').getByRole('row')).not.toHaveCount(0)
  })

  test('on a phone a share’s bar takes the width of the page, under a name that is not cut; on a desktop it stands between the name and the share', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/alegeri/loc/54975')
    await waitForPageReady(page)
    const row = page.getByTestId('loc-primaria').getByRole('region', { name: 'Primar, 2024' }).getByRole('listitem').first()
    await expect(row).toBeVisible()
    const boxes = async () => {
      const [name, track, share] = await Promise.all([0, 1, 2].map((index) => row.locator(':scope > span').nth(index).boundingBox()))
      if (!name || !track || !share) throw new Error('A share row draws a name, a bar and a share')
      return { name, track, share }
    }
    const phone = await boxes()
    expect(phone.track.width).toBeGreaterThan(280)
    expect(phone.track.y).toBeGreaterThanOrEqual(phone.name.y + phone.name.height)
    expect(phone.share.x).toBeGreaterThan(phone.name.x)
    expect(await row.locator('[title]').first().evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(false)

    await page.setViewportSize({ width: 1440, height: 900 })
    const desktop = await boxes()
    expect(desktop.track.x).toBeGreaterThanOrEqual(desktop.name.x + desktop.name.width)
    expect(desktop.share.x).toBeGreaterThanOrEqual(desktop.track.x + desktop.track.width)
  })

  test('the places search’s CUI lands on the place page', async ({ page }) => {
    await page.goto('/alegeri/loc?cui=4305857')
    await waitForPageReady(page)
    expect(new URL(page.url()).pathname).toBe('/alegeri/loc/54975')
  })
})
