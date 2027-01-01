/**
 * Integration tests for the act page (`/legislation/acts/$actId`): the head, the reading bar and the box about the text
 * shown as the server renders them, a refused `?doc=`, and the version select writing the address.
 *
 * Every read is recorded (TEST-001): the GraphQL ones, the server's act and the browser's outline, by the ssr-api
 * harness (`tests/utils/ssr-api`); the text's REST render reads by `answerRenderReads` below, which that harness does
 * not take. `SSR_API_MODE=record` saves both from the dev API; otherwise an unrecorded render read fails its test. The
 * act is Legea nr. 98/2016.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { Page } from '@playwright/test'
import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'

const RENDER_FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/legislation-act-flow')
const RECORD = process.env.SSR_API_MODE === 'record'
const UPSTREAM = (process.env.SSR_API_UPSTREAM ?? process.env.VITE_API_URL ?? '').replace(/\/+$/u, '')

/**
 * The act text's render reads (`/api/v1/legal/documents/:id/render[/chunks/:n]`), answered from
 * `tests/fixtures/legislation-act-flow`, one file per path. Returns the paths it could not answer, for the test to fail on.
 */
async function answerRenderReads(page: Page): Promise<string[]> {
  const missing: string[] = []
  await page.route(/\/api\/v1\/legal\/documents\/[^/]+\/render(?:\/chunks\/\d+)?(?:\?.*)?$/u, async (route) => {
    const { pathname } = new URL(route.request().url())
    const file = join(RENDER_FIXTURES, `${pathname.replace(/^\/api\/v1\/legal\/documents\//u, '').replace(/[^\w.-]+/gu, '_')}.json.gz`)
    if (RECORD) {
      const answer = await fetch(`${UPSTREAM}${pathname}`, { headers: { Accept: 'application/json' } })
      const body = await answer.text()
      if (answer.ok) {
        mkdirSync(RENDER_FIXTURES, { recursive: true })
        writeFileSync(file, gzipSync(body, { level: 9 }))
      }
      return route.fulfill({ status: answer.status, contentType: 'application/json', body })
    }
    if (!existsSync(file)) {
      missing.push(pathname)
      return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"no recording"}' })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: gunzipSync(readFileSync(file)).toString('utf8') })
  })
  return missing
}

const ACT = '/legislation/acts/72159'

type StubTool = { readonly name: string; readonly execute: (input: unknown, options: unknown) => Promise<unknown> }

/** A browser that offers WebMCP: `document.modelContext` keeps what the page registers, for the test to call. */
async function offerWebMcp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const tools: StubTool[] = []
    Object.defineProperty(document, 'modelContext', { configurable: true, value: { registerTool: async (tool: StubTool) => void tools.push(tool) } })
    ;(window as unknown as { __webmcpTools: StubTool[] }).__webmcpTools = tools
  })
}

const toolNames = (page: Page) => page.evaluate(() => (window as unknown as { __webmcpTools: StubTool[] }).__webmcpTools.map((tool) => tool.name))

/** Calls a registered tool in the page, as the browser's agent would. */
const callTool = (page: Page, name: string, input: Record<string, unknown> = {}) =>
  page.evaluate(
    async ([toolName, toolInput]) => (window as unknown as { __webmcpTools: StubTool[] }).__webmcpTools.find((tool) => tool.name === toolName)?.execute(toolInput, { signal: new AbortController().signal }),
    [name, input] as const,
  ) as Promise<Record<string, unknown> | undefined>

const textStatus = async (page: Page) => ((await callTool(page, 'get_legal_act'))?.['text'] as { readonly status?: string } | undefined)?.status

test.describe('Act page', () => {
  let missing: string[] = []
  test.beforeEach(async ({ page }) => {
    missing = await answerRenderReads(page)
  })
  test.afterEach(() => {
    expect(missing, 'render reads with no recording: run this spec with SSR_API_MODE=record').toEqual([])
  })

  test('the server renders the head, the reading bar and what is to know about the text shown', async ({ page }) => {
    const response = await page.goto(ACT)
    await waitForPageReady(page)

    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Legea nr. 98/2016')
    await expect(page).toHaveTitle(/Legea nr\. 98\/2016/u)
    // the head's facts, each under its name
    await expect(page.locator('header dl dt').first()).toHaveText('Tip')
    // the text's and the record's places, which links elsewhere on the site point at
    await expect(page.locator('section#act-text')).toHaveCount(1)
    await expect(page.locator('section#act-fisa')).toHaveCount(1)
    // the version on show is named and can be changed, once on the page
    const about = page.getByRole('complementary', { name: 'Despre textul afișat' })
    await expect(about).toHaveCount(1)
    await expect(about.getByRole('combobox', { name: 'Versiunea textului' })).toHaveCount(1)
    // no id of a string without a translation in what the server wrote
    const html = await response?.text()
    expect(html).toContain('Sari la textul actului')
  })

  test('the record tells the law’s way through Parliament before its publication, each step linked', async ({ page }) => {
    await page.goto(ACT)
    await waitForPageReady(page)

    const row = page.locator('section[aria-labelledby="act-parliament-heading"]')
    await expect(row.getByRole('heading', { level: 3 })).toContainText('Parcursul în Parlament 1 proiect, 1 vot final')
    await expect(row.getByRole('link', { name: 'Proiect de Lege privind achiziţiile publice' })).toHaveAttribute('href', '/parlament/proiecte/15472')
    await expect(row.getByRole('link', { name: 'Vot final, Senat' })).toHaveAttribute('href', /^\/parlament\/voturi\/senat\/senat(?::|%3A)1F6D4388-A2BC-4775-A886-677CD55EB907$/u)
    await expect(row).toContainText('87 pentru, 0 împotrivă, 1 abținere')
    await expect(row.locator('xpath=following-sibling::section[1]')).toHaveAttribute('aria-labelledby', 'act-publication-heading')
  })

  test('a document that is not the act’s is refused in the server’s answer, with the way out', async ({ page }) => {
    const response = await page.goto(`${ACT}?doc=nu-este-al-actului&nod=r10`)
    await waitForPageReady(page)

    expect(response?.status()).toBe(200)
    const notice = page.getByRole('status').filter({ hasText: 'Documentul cerut nu aparține acestui act' })
    await expect(notice).toHaveCount(1)
    await expect(notice.getByRole('link', { name: 'Elimină parametrul din adresă' })).toHaveAttribute('href', /\/legislation\/acts\/72159$/u)
  })

  test('a hand-typed place the router reads as a number opens the text, without a server error', async ({ page }) => {
    // `?nod=1` arrives as the number 1, which is no path: it is dropped, never a 500 (LEGAL-001).
    for (const address of [`${ACT}?nod=1`, `${ACT}?nod=0.1`]) {
      const response = await page.goto(address)
      expect(response?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Legea nr. 98/2016')
    }
  })

  test('C11: the act page’s WebMCP readers name the edition on screen and cite a provision of it', async ({ page }) => {
    await offerWebMcp(page)
    await page.goto(ACT)
    await waitForPageReady(page)

    await expect.poll(() => toolNames(page)).toEqual(['get_legal_act', 'get_act_provision'])
    await expect.poll(() => textStatus(page), { timeout: 30000 }).toBe('ready')
    const act = await callTool(page, 'get_legal_act')
    expect(act).toMatchObject({ act: { actId: '72159', citation: 'Legea nr. 98/2016' }, edition: { request: { doc: null, state: 'none' }, shown: { selection: 'site-default' } } })
    const pinned = new URL(String((act?.['edition'] as { readonly shown: { readonly url: string } }).shown.url))
    expect(pinned.pathname).toBe(ACT)
    expect(pinned.searchParams.get('doc')).not.toBeNull()

    await expect.poll(async () => (await callTool(page, 'get_act_provision', { article: '1' }))?.['status'], { timeout: 30000 }).toBe('ready')
    const provision = await callTool(page, 'get_act_provision', { article: '1' })
    expect(provision).toMatchObject({ citation: { act: 'Legea nr. 98/2016' } })
    const cited = new URL(String(provision?.['url']))
    expect(cited.searchParams.get('doc')).toBe(pinned.searchParams.get('doc'))
    expect(cited.searchParams.get('nod')).not.toBeNull()
  })

  test('C11: after a refused ?doc=, the readers say so and never call the default text the one asked for', async ({ page }) => {
    await offerWebMcp(page)
    await page.goto(`${ACT}?doc=nu-este-al-actului&nod=r10`)
    await waitForPageReady(page)

    await expect.poll(() => textStatus(page), { timeout: 30000 }).toBe('ready')
    expect(await callTool(page, 'get_legal_act')).toMatchObject({
      edition: { request: { doc: 'nu-este-al-actului', state: 'refused' }, shown: { selection: 'default-after-refused-request' } },
      provisionRequest: { nod: 'r10', state: 'ignored-with-refused-doc' },
    })
    // The default text is on the page beside the notice, but nothing is quoted or linked under the refused request.
    const provision = await callTool(page, 'get_act_provision', { article: '1' })
    expect(provision).toMatchObject({ status: 'edition-refused', request: { doc: 'nu-este-al-actului' } })
    expect(provision).not.toHaveProperty('url')
    expect(provision).not.toHaveProperty('text')
  })

  test('choosing another version writes it in the address', async ({ page }) => {
    await page.goto(ACT)
    await waitForPageReady(page)

    const select = page.getByRole('complementary', { name: 'Despre textul afișat' }).getByRole('combobox', { name: 'Versiunea textului' })
    // React must hold the control before a choice counts (a choice made earlier is lost without a word).
    await expect
      .poll(() => select.evaluate((element) => Object.keys(element).some((key) => key.startsWith('__reactProps$'))), { timeout: 30000 })
      .toBe(true)
    const other = await select.evaluate((element) => {
      const options = [...(element as HTMLSelectElement).options].filter((option) => !option.disabled && option.value !== '')
      return options.find((option) => !option.selected)?.value ?? null
    })
    test.skip(other === null, 'the act has one readable version on this corpus')
    // the chosen version's text is read once it is chosen: waited for, so the read is this test's, recorded and answered
    const read = page.waitForResponse((response) => response.url().includes(`/legal/documents/${String(other)}/render`))
    // so are its contents, asked in parts until one names no next (`fetchLegalOutlineLive`): ended before the last, this
    // test left that read to the next one's check
    const contents = page.waitForResponse(async (response) => {
      if (response.request().method() !== 'POST' || !response.url().endsWith('/graphql')) return false
      const asked = response.request().postDataJSON() as { query: string; variables?: { documentId?: string } }
      if (!asked.query.includes('legalDocumentOutline(') || asked.variables?.documentId !== other) return false
      const answer = (await response.json()) as { errors?: unknown; data?: { legalDocumentOutline?: { entries: unknown[]; next: string | null } } }
      const outline = answer.data?.legalDocumentOutline
      return answer.errors !== undefined || outline === undefined || outline.next === null || outline.entries.length === 0
    })
    await select.selectOption(other)
    // the select also takes the reader to the text's start (`#act-text`)
    await expect(page).toHaveURL(new RegExp(`[?&]doc=${String(other)}(?:[&#]|$)`, 'u'))
    await read
    expect(await (await contents).json(), 'the last part of its contents').toMatchObject({ data: { legalDocumentOutline: { next: null } } })
  })
})

/** The head's and the status's contract as the server answers it, read without a browser (legislation-plan.md §4.1). */
test.describe('Act page, SEO contract', () => {
  const tag = (html: string, pattern: RegExp) => pattern.exec(html)?.[1] ?? null
  const headOf = (html: string) => html.slice(0, html.indexOf('</head>'))

  test('names the act in the head: canonical, robots, social tags and its share image, a Legislation node, no AI text', async ({ page }) => {
    const response = await page.request.get(ACT)
    expect(response.status()).toBe(200)
    const html = await response.text()
    const head = headOf(html)
    expect(tag(head, /<link rel="canonical" href="([^"]+)"/u)).toMatch(/\/legislation\/acts\/72159$/u)
    expect(tag(head, /<meta name="robots" content="([^"]+)"/u)).toBe('index,follow')
    // An OPEN act: its served subject completes its name (legislation-plan.md §12; recorded LegalActAccess).
    expect(tag(head, /<meta property="og:title" content="([^"]+)"/u)).toBe('Legea nr. 98/2016 privind achizițiile publice — Transparenta.eu')
    expect(tag(head, /<meta property="og:image" content="([^"]+)"/u)).toMatch(/\/legislation\/acts\/72159\/share-image\.png\?iv=\d+$/u)
    // The factual description: it starts with the act's name, never with the AI summary's words.
    expect(tag(head, /<meta name="description" content="([^"]+)"/u)).toMatch(/^Legea nr\. 98\/2016 privind achizițiile publice/u)
    expect(html).toContain('"@type":"Legislation"')
  })

  test('keeps a view of the act out of the index (D1)', async ({ page }) => {
    const html = headOf(await (await page.request.get(`${ACT}?nod=r10`)).text())
    expect(tag(html, /<meta name="robots" content="([^"]+)"/u)).toBe('noindex,follow')
    expect(html).not.toContain('rel="canonical"')
  })

  test('answers 404 before any read for what is no act id, and 301 for a zero-padded one', async ({ page }) => {
    for (const path of ['/legislation/acts/abc', '/legislation/acts/10000000001']) {
      expect((await page.request.get(path, { maxRedirects: 0 })).status(), path).toBe(404)
    }
    const moved = await page.request.get('/legislation/acts/072159?nod=r10', { maxRedirects: 0 })
    expect(moved.status()).toBe(301)
    expect(moved.headers()['location']).toBe('/legislation/acts/72159?nod=r10')
  })
})
