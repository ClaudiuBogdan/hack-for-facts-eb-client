/**
 * Integration tests for the procurement analytics page (`/procurement/analytics`)
 * and the addresses that lead to it: the explorer's old `/procurement/search`,
 * an old `/procurement` link carrying an explorer choice, the first release's
 * `/achizitii/cautare` — each asks its question again in the page's words.
 * The page's controls write the address: a question is a link.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'
import { LEGACY_PROCUREMENT_OFF, legacyProcurementOff } from '../utils/legacy-procurement'
import type { Page } from '@playwright/test'

/**
 * TEST-001: every GraphQL read the page makes, the server render's and the browser's, is answered from
 * tests/fixtures/ssr-api (recorded from the dev API with SSR_API_MODE=record, one snapshot, so the browser asks
 * with the build the server read), and an unrecorded read fails the test.
 */

/**
 * The GraphQL reads each page has in flight. A test that ends on a change of question waits for them
 * (`graphqlSettled`): `networkidle` was reached at load and does not wait for later reads, so the page would
 * close with the new question's reads unanswered, and a recording would never hold them (TEST-001).
 */
const inFlight = new WeakMap<Page, Set<unknown>>()
test.beforeEach(async ({ page }) => {
  const reads = new Set<unknown>()
  inFlight.set(page, reads)
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/graphql')) reads.add(request)
  })
  page.on('requestfinished', (request) => reads.delete(request))
  page.on('requestfailed', (request) => reads.delete(request))
})
const graphqlSettled = (page: Page) => expect.poll(() => inFlight.get(page)?.size ?? 0, { timeout: 30_000 }).toBe(0)

const ROUTE = '/procurement/analytics'

/**
 * The front door reads the last complete calendar year (`homeYear()`), and its recordings (tests/fixtures/ssr-api) are
 * keyed on it: they were recorded for 2025. From January 2027 the page asks for 2026, which no recording answers, so its
 * specs skip, saying so, until they are recorded again (SSR_API_MODE=record) and this year moved on.
 *
 * The charts' two browser reads (ProcurementHomeTrends and the winners' AnalyticsRanking) were recorded on 1 December
 * 2026, after the API had published again since the snapshot the other recordings share. A record run takes every read
 * again, so only these two were kept, and each answer's disclosure key was set to the snapshot's (the page refuses an
 * answer served under another publication than the release state it read).
 */
const FRONT_DOOR_RECORDED_YEAR = 2025
/** The year the front door reads, as `homeYear()` derives it (the page's model module carries Lingui macros a spec can't load). */
const homeYear = () => new Date().getFullYear() - 1
const FRONT_DOOR_RERECORD = `The front door's recordings are for ${FRONT_DOOR_RECORDED_YEAR}: record them again for the page's year (SSR_API_MODE=record) and move FRONT_DOOR_RECORDED_YEAR.`

/** The address's params, as the page wrote them. */
const params = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams)
const pathname = (page: Page) => new URL(page.url()).pathname
/** The explorer's own default when a link named no period: the previous calendar year. */
const LAST_YEAR = String(new Date().getFullYear() - 1)

test.describe('Procurement analytics — addresses and controls', () => {
  test('an old explorer list lands on the same records', async ({ page }) => {
    await page.goto('/procurement/search?view=list&grain=direct_acquisitions&authority_cui=4305857&sort=date_desc&page=2')
    await waitForPageReady(page)

    await expect.poll(() => pathname(page)).toBe(ROUTE)
    expect(params(page)).toEqual({ cumparator: '4305857', perioada: LAST_YEAR, dupa: 'inregistrari' })
  })

  test('an old /procurement link carrying an explorer choice asks the analytics page', async ({ page }) => {
    await page.goto('/procurement?view=list&q=spital')
    await waitForPageReady(page)

    await expect.poll(() => pathname(page)).toBe(ROUTE)
    // The list stays a list; with the title unread it is no longer the title's own default, so the address says it.
    expect(params(page)).toEqual({ tip: 'contracte', perioada: LAST_YEAR, titlu: 'spital', dupa: 'inregistrari' })
    // The contract grain refuses title words for now (PROC-003): the page says it could not use them, and why, rather than
    // answer a wider question under them.
    // The notes marker turns amber with its count; its popover holds the note.
    await page.getByRole('button', { name: /atenționări$/u }).first().click()
    const notes = page.getByRole('dialog')
    await expect(notes.getByText(/Din adresă n-am putut folosi: titlu=spital/u)).toBeVisible()
    await expect(notes.getByText(/Pentru contracte nu se pot alege încă locul instituției, procedura, cuvintele din titlu și valoarea/u)).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).not.toContainText('spital')
  })

  test('the old category page asks the analytics page about its category', async ({ page }) => {
    await page.goto('/procurement/categories/45')
    await waitForPageReady(page)

    await expect.poll(() => pathname(page)).toBe(ROUTE)
    expect(params(page)).toEqual({ cpv: '45' })
    // The category's code over the headline, and the page's title naming it.
    await expect(page.getByText('CPV', { exact: true })).toBeVisible()
    await expect(page).toHaveTitle(/\(CPV 45\)/u)
  })

  test('each population’s tab says its count for the question', async ({ page }) => {
    // The contracts tab counts legacy rows.
    test.skip(await legacyProcurementOff(), LEGACY_PROCUREMENT_OFF)
    await page.goto(`${ROUTE}?cpv=45`)
    await waitForPageReady(page)

    const tabs = page.getByRole('navigation', { name: 'Ce înregistrări' }).getByRole('button')
    await expect(tabs).toHaveCount(3)
    for (const tab of await tabs.all()) await expect(tab).toContainText(/\d/u)
  })

  test('/procurement is still the front door', async ({ page }) => {
    test.skip(homeYear() !== FRONT_DOOR_RECORDED_YEAR, FRONT_DOOR_RERECORD)
    await page.goto('/procurement')
    await waitForPageReady(page)
    expect(pathname(page)).toBe('/procurement')
  })

  test('the front door lists the national contract awards and draws its charts: the year’s largest, who buys and wins, how and when', async ({ page }) => {
    test.skip(homeYear() !== FRONT_DOOR_RECORDED_YEAR, FRONT_DOOR_RERECORD)
    // The year's largest are in the server's HTML, before any script: the award's link, and an association said as one.
    const html = await (await page.request.get('/procurement')).text()
    expect(html).toMatch(/href="\/procurement\/contract-awards\/elicitatie_api_pub(?::|%3A)ca(?::|%3A)100548706(?::|%3A)106357678"/u)
    expect(html).toContain('În asociere:')

    await page.goto('/procurement')
    await waitForPageReady(page)
    // The figures under the header, then the map, then a band per question (owner, 1 December 2026).
    await expect(page.locator('section[id]').evaluateAll((bands) => bands.map((band) => band.id))).resolves.toEqual(['judete', 'ce', 'mari', 'cine-cumpara', 'cine-vinde', 'cum', 'in-timp', 'recente'])
    // Each award opens its own page, the whole list the analysis.
    const largest = page.locator('#mari')
    await expect(largest.locator('a[href^="/procurement/contract-awards/"]').first()).toBeVisible()
    await expect(largest.getByRole('link', { name: 'Vezi toate în analiză' })).toHaveAttribute('href', /\/procurement\/analytics\?.*tip=contracte/u)
    // The charts' reads are the browser's: the buyers by awarded value, who wins (a reserved group never a link), the value bands.
    await expect(page.locator('#cine-cumpara a[href^="/procurement/institutions/"]').first()).toBeVisible()
    // The contract buyers, ranked by awarded value (owner, 1 December 2026): the switch shows the national read's own rows.
    await page.locator('#cine-cumpara').getByRole('radio', { name: 'Contracte', exact: true }).click()
    await expect(page.locator('#cine-cumpara a[href^="/procurement/institutions/36727850"]')).toBeVisible()
    const sellers = page.locator('#cine-vinde')
    await expect(sellers.getByText('Contracte în asociere, neatribuite unei firme')).toBeVisible()
    await expect(sellers.locator('a[href*="joint"], a[href*="withheld"]')).toHaveCount(0)
    await expect(page.locator('#cum').getByText('sub 1.000 lei')).toBeVisible()
    await expect(page.locator('#in-timp').getByRole('button', { name: /^decembrie 2025: /u })).toBeVisible()
    // The newest complete month's, read in the browser once the national read gives the month.
    const recent = page.locator('#recente')
    await expect(recent.getByRole('heading', { name: /^Cele mai mari din /u })).toBeVisible()
    await expect(recent.locator('a[href^="/procurement/contract-awards/"]').first()).toBeVisible()
    await expect(page.getByText(/vine în curând/u)).toHaveCount(0)
    await graphqlSettled(page)
  })

  test('a population in the bar writes its own address', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await page.getByRole('navigation', { name: 'Ce înregistrări' }).getByRole('button', { name: /Contracte atribuite/ }).click()
    await expect.poll(() => params(page).tip).toBe('contracte')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Contractele atribuite')
  })

  test('a change of question keeps the site’s own keys: the page stays in its language', async ({ page }) => {
    await page.goto(`${ROUTE}?lang=en`)
    await waitForPageReady(page)

    await page.getByRole('navigation', { name: 'Which records' }).getByRole('button', { name: /Contracts awarded/ }).click()
    await expect.poll(() => params(page).tip).toBe('contracte')
    expect(params(page).lang).toBe('en')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  // Direct purchases, the page's default, have no title search and no firm's place (D6): these ask about contracts.
  test('a filter’s ✕ in the headline drops it from the address', async ({ page }) => {
    await page.goto(`${ROUTE}?judet=SB`)
    await waitForPageReady(page)

    // From `sm` the ✕ shows, and takes a click, once its phrase is under the pointer — the way a reader reaches it.
    await page.getByRole('heading', { level: 1 }).getByText(/Sibiu/).first().hover()
    await page.getByRole('button', { name: /Scoate „.*Sibiu/ }).first().click()
    await expect.poll(() => params(page).judet).toBeUndefined()
  })

  test('the filters sheet picks a place from its region down, and a step of its path widens it', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await page.getByRole('button', { name: /^Filtre/ }).first().click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('combobox', { name: 'Locul instituției', exact: true }).click()
    await sheet.getByRole('option', { name: 'Centru', exact: true }).click()
    await expect.poll(() => params(page).regiune).toBe('Centru')
    await sheet.getByRole('option', { name: 'Sibiu', exact: true }).click()
    await expect.poll(() => params(page).judet).toBe('SB')
    // The county's largest localities, from the map's file.
    await sheet.getByRole('option', { name: /^Sibiu/ }).first().click()
    await expect.poll(() => params(page).localitate).toBe('143450')
    await expect(sheet.getByText('Municipiul Sibiu', { exact: true })).toBeVisible()
    // The contract tabs cannot take a buyer place for now (PROC-003): their counts are a dash, never a wider question's number.
    // (The open sheet hides the page behind it from the accessibility tree, so the text is found by itself.)
    await expect(page.getByText('Numărul nu se arată: aici nu se pot aplica toate filtrele întrebării.').first()).toBeAttached()

    await sheet.getByRole('button', { name: 'Jud. Sibiu', exact: true }).click()
    await expect.poll(() => params(page).judet).toBe('SB')
    expect(params(page).localitate).toBeUndefined()

    // Each contract tab's count is a dash with its reason, and no number.
    // (The place field takes the first Escape for its own list; the next closes the sheet.)
    await expect(async () => {
      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden({ timeout: 1_000 })
    }).toPass({ timeout: 10_000 })
    const tabs = page.getByRole('navigation', { name: 'Ce înregistrări' })
    for (const name of [/^Contracte/u, /^Acorduri-cadru/u]) {
      const tab = tabs.getByRole('button', { name })
      await expect(tab).toContainText('—')
      await expect(tab).toContainText('Numărul nu se arată: aici nu se pot aplica toate filtrele întrebării.')
      await expect(tab).not.toContainText(/\d/u)
    }
    // A move to the contracts keeps the county in the address, said unread rather than dropped unsaid.
    await tabs.getByRole('button', { name: /^Contracte/u }).click()
    await expect.poll(() => params(page).tip).toBe('contracte')
    expect(params(page).judet).toBe('SB')
    await page.getByRole('button', { name: /atenționări$/u }).first().click()
    await expect(page.getByRole('dialog').getByText(/Din adresă n-am putut folosi: judet=SB/u)).toBeVisible()
    // The new question's reads answer before the page closes, so a recording holds them (TEST-001).
    await graphqlSettled(page)
  })

  test('the filters sheet’s place search takes the keys, and offers no firm’s place on any tab (PROC-002)', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=contracte`)
    await waitForPageReady(page)

    await page.getByRole('button', { name: /^Filtre/ }).first().click()
    const sheet = page.getByRole('dialog')
    // No firm's place: no source the API serves gives one, and the sheet says so. No buyer place on the contract tabs either,
    // for now (PROC-003), said once.
    await expect(sheet.getByRole('combobox', { name: 'Locul firmei', exact: true })).toHaveCount(0)
    await expect(sheet.getByText('Locul firmei nu se poate alege: sursele servite nu îl dau.')).toBeVisible()
    await expect(sheet.getByRole('combobox', { name: 'Locul instituției', exact: true })).toHaveCount(0)
    await sheet.getByRole('radio', { name: 'Achiziții', exact: true }).click()
    await expect.poll(() => params(page).tip).toBeUndefined()

    const field = sheet.getByRole('combobox', { name: 'Locul instituției', exact: true })
    await field.click()
    await field.pressSequentially('cluj napoca')
    await expect(sheet.getByRole('option', { name: /^Cluj-Napoca/ })).toBeVisible()
    // Escape closes the list, not the sheet.
    await field.press('Escape')
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('option', { name: /^Cluj-Napoca/ })).toHaveCount(0)

    await field.click()
    await field.pressSequentially('cluj napoca')
    await field.press('ArrowDown')
    await expect(field).toHaveAttribute('aria-activedescendant', /option-0$/)
    // The new question's ranking, its last read to start: nothing is in flight the moment the address changes (TEST-001).
    const ranked = page.waitForResponse((response) => {
      const body = response.request().postData() ?? ''
      return response.url().includes('/graphql') && body.includes('AnalyticsRanking') && body.includes('"buyerSiruta":"54975"')
    })
    await field.press('Enter')
    await expect.poll(() => params(page).localitate).toBe('54975')
    await ranked
    // The field gave way to the chip: the focus goes to its ✕, not to the top of the sheet.
    await expect(sheet.getByRole('button', { name: 'Scoate Municipiul Cluj-Napoca' })).toBeFocused()
    // The new question's reads answer before the page closes, so a recording holds them (TEST-001).
    await graphqlSettled(page)
  })

  test('the filters sheet lets the focus move on from a field its leaving changes', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await page.getByRole('button', { name: /^Filtre/ }).first().click()
    const sheet = page.getByRole('dialog')
    // The place's list closes as the focus leaves: the focus reaches the next field, not the sheet.
    const place = sheet.getByRole('combobox', { name: 'Locul instituției', exact: true })
    await place.click()
    await expect(place).toHaveAttribute('aria-expanded', 'true')
    await place.press('Tab')
    await expect(sheet.getByRole('combobox', { name: 'Firma', exact: true })).toBeFocused()
    await expect(place).toHaveAttribute('aria-expanded', 'false')
    // No tab takes title words now (direct purchases' titles are withheld, D6; the contract tabs' are refused, PROC-003), so the
    // title field is nowhere to leave: its leave, chip and focus come back here with PROC-003's server side.
    await expect(sheet.getByRole('textbox', { name: 'Titlul conține' })).toHaveCount(0)
  })

  test('the filters sheet clears everything at once, and nothing typed comes back', async ({ page }) => {
    await page.goto(`${ROUTE}?judet=SB`)
    await waitForPageReady(page)

    await page.getByRole('button', { name: /^Filtre/ }).first().click()
    const sheet = page.getByRole('dialog')
    // (A title typed, then a click elsewhere, comes back here with PROC-003's server side: no tab takes title words now.)
    // A value typed, then „Șterge tot": everything goes, nothing comes back.
    await sheet.getByRole('textbox', { name: 'Valoarea de la, lei', exact: true }).fill('1000')
    await sheet.getByRole('button', { name: 'Șterge tot' }).click()
    await expect.poll(() => params(page).judet).toBeUndefined()
    await page.waitForTimeout(300)
    expect(params(page).titlu).toBeUndefined()
    expect(params(page).valoare).toBeUndefined()
  })
})

type StubTool = { readonly name: string; readonly execute: (input: unknown, options: unknown) => Promise<unknown> }

/** A browser that offers WebMCP: `document.modelContext` keeps what the page registers, until it unregisters, for the test to call. */
async function offerWebMcp(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const tools: StubTool[] = []
    const registerTool = async (tool: StubTool, options?: { readonly signal?: AbortSignal }) => {
      tools.push(tool)
      options?.signal?.addEventListener('abort', () => void tools.splice(tools.indexOf(tool), 1))
    }
    Object.defineProperty(document, 'modelContext', { configurable: true, value: { registerTool } })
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

/**
 * C11 (webmcp-procurement-07): the page's WebMCP tools. Only questions other tests here already ask, so every read is
 * recorded (TEST-001): the bare page, then the direct purchases of buyer 4305857 in the explorer's default year as a list.
 */
test.describe('Procurement analytics — WebMCP', () => {
  test('C11: the action selects a buyer’s records through the page’s own address; the reader gives its settled first page', async ({ page }) => {
    await offerWebMcp(page)
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await expect.poll(() => toolNames(page)).toEqual(['select_procurement_records', 'get_procurement_records'])
    // The bare page ranks categories: the reader says so and lists nothing.
    expect(await callTool(page, 'get_procurement_records')).toMatchObject({ status: 'not-records-view', groupedBy: 'categorie' })

    const moved = await callTool(page, 'select_procurement_records', { type: 'direct-purchases', buyerCui: '4305857', year: Number(LAST_YEAR) })
    expect(moved).toMatchObject({ status: 'navigated', type: 'direct-purchases' })
    // The same address the page's own controls write for that question.
    await expect.poll(() => params(page)).toEqual({ cumparator: '4305857', perioada: LAST_YEAR, dupa: 'inregistrari' })

    // Loading until the list holds its answer, then the answer the list shows, never more than its first page.
    await expect.poll(async () => (await callTool(page, 'get_procurement_records'))?.['status'], { timeout: 30_000 }).toBe('ready')
    const records = await callTool(page, 'get_procurement_records')
    expect(records).toMatchObject({ question: { type: 'direct-purchases', buyerCui: '4305857' }, source: { name: 'SEAP' }, valueBasis: 'counted-direct-purchase-value-ron-excluding-vat' })
    // The recorded first page of this buyer's year holds records (AnalyticsRecords, TEST-001): an empty answer is a failure here.
    expect(records).toMatchObject({ outcome: 'records' })
    const rows = (records?.['rows'] ?? []) as readonly { readonly url: string | null; readonly supplier: Record<string, unknown> | null }[]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.length).toBeLessThanOrEqual(25)
    expect(rows.some((row) => row.url !== null)).toBe(true)
    for (const row of rows) {
      expect(row.url ?? '').toMatch(/\/procurement\/direct-acquisitions\/[^/?]+$/u)
      // A supplier is said by its name or as withheld: never by a code.
      expect(row.supplier === null || !('cui' in row.supplier)).toBe(true)
    }
    // Each row is a row of the list on screen: its link is there.
    for (const row of rows.slice(0, 3)) {
      if (row.url !== null) await expect(page.locator(`a[href="${new URL(row.url).pathname}"]`).first()).toBeAttached()
    }
    await graphqlSettled(page)
  })

  test('C11: the reader returns no later page, whatever the page holds', async ({ page }) => {
    await offerWebMcp(page)
    await page.goto(`${ROUTE}?cumparator=4305857&perioada=${LAST_YEAR}&dupa=inregistrari&pagina=2`)
    await waitForPageReady(page)

    await expect.poll(() => toolNames(page)).toContain('get_procurement_records')
    expect(await callTool(page, 'get_procurement_records')).toMatchObject({ status: 'later-page-not-returned', page: 2 })
    // An input the page cannot take is refused, naming the field, and the address stays.
    await expect(callTool(page, 'select_procurement_records', { type: 'framework-agreements', order: 'value' })).rejects.toThrow(/order/u)
    expect(params(page).pagina).toBe('2')
    await graphqlSettled(page)
  })
})

test.describe('Procurement analytics — the filters sheet on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a tap from an open place list to the next search keeps that search in view', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await page.getByRole('button', { name: /^Filtre/ }).first().tap()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('combobox', { name: 'Locul instituției', exact: true }).tap()
    await expect(sheet.getByRole('option', { name: 'Centru', exact: true })).toBeVisible()
    // The list closes as the focus leaves; the search tapped rises to the top of the sheet, not off by the list's height.
    const firm = sheet.getByRole('combobox', { name: 'Firma', exact: true })
    await firm.tap()
    await expect(firm).toBeFocused()
    await expect(firm).toBeInViewport()
  })
})
