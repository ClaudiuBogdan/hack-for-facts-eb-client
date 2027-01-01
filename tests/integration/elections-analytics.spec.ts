/**
 * Integration tests for the elections analysis page (`/alegeri/analize`). The page renders on the server from the
 * recorded answers (tests/fixtures/ssr-api; record with SSR_API_MODE=record): the local mandates of 2024 and the
 * events. The tests hold the page to its structure — the views, the sections, the address it answers — and to the
 * figures' rules: missing is never zero, a view not drawn yet lists its sections.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForPageReady } from '../utils/test-helpers'
import type { Locator, Page } from '@playwright/test'

const ROUTE = '/alegeri/analize'

/**
 * The canonical links of the server's document: the ones a crawler reads. (Without VITE_SITE_URL, as in CI, the
 * browser's head re-run adds its own origin's; deployed builds set the variable, so the two agree there. The same
 * check as public-enterprise-page.spec.ts.)
 */
const serverCanonicals = async (page: Page, path: string) => (await (await page.request.get(path)).text()).match(/<link rel="canonical" href="[^"]*"/gu) ?? []

const params = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams)
const views = (page: Page) => page.getByRole('navigation', { name: 'Ce citești' })

async function mapPoint(map: Locator, x: number, y: number) {
  await map.scrollIntoViewIfNeeded()
  return map.evaluate((svg, [gx, gy]) => {
    const at = new DOMPoint(gx, gy).matrixTransform((svg as SVGSVGElement).getScreenCTM()!)
    return { x: at.x, y: at.y }
  }, [x, y] as const)
}

test.describe('Elections analysis — the server render', () => {
  test('the bare page answers the Mandate view for the whole country', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await expect(page).toHaveTitle('Mandate la alegerile locale 2024 — Transparenta.eu')
    const canonicals = await serverCanonicals(page, ROUTE)
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0]).toMatch(/\/alegeri\/analize"$/u)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cine a obținut mandatele la alegerile locale din 2024, în toată țara')
    await expect(views(page).getByRole('link')).toHaveText(['Partide', 'Mandate', 'Hartă', 'Prezență', 'Curse', /^Referen\u00addumuri$/u])
    await expect(views(page).getByRole('link', { name: 'Mandate' })).toHaveAttribute('aria-current', 'page')
    // Real links in the server's HTML: a crawler or an agent reaches every view (each one noindex).
    const html = await (await page.request.get(ROUTE)).text()
    expect(html).toMatch(/<a [^>]*href="\/alegeri\/analize\?tip=partide"/u)
    await expect(page.getByRole('navigation', { name: 'Secțiunile vederii' }).getByRole('link')).toHaveText(['Primării', 'Pe alegeri', 'Consiliul județean', 'Județe', 'Consilieri locali'])
    await expect(page.getByRole('region', { name: 'Cifre-cheie' })).toContainText('Primari')
    await expect(page.locator('#mandate-primarii [role="img"]')).toHaveAttribute('aria-label', /^PSD /u)
    await expect(page.locator('#mandate-consiliu')).toContainText('Prima repartizare')
    await expect(page.locator('#mandate-consiliu')).toContainText('A doua repartizare')
  })

  test('Pe alegeri shows two earlier counts and the published 2024 waffle', async ({ page }) => {
    await page.goto(`${ROUTE}?dupa=alegeri`)
    await waitForPageReady(page)
    const elections = page.locator('#mandate-alegeri')
    await expect(elections.getByRole('img')).toHaveCount(3)
    await expect(elections).toContainText('2020 (rezultat derivat din voturi)')
    await expect(elections.getByRole('img').last()).toHaveAttribute('aria-label', /^PSD /u)
  })

  test('the server sends the figures in the document, and the browser does not read them again', async ({ page }) => {
    // The document itself, before any script runs: the mandates are in it, folded into party lines.
    const document = await (await page.request.get(ROUTE)).text()
    expect(document).toMatch(/role="img" aria-label="PSD [\d.,]+, PNL [\d.,]+/u)
    expect(document).toContain('Prima repartizare')
    expect(document).not.toContain('~independent')

    const browserReads: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/graphql') && (request.postData() ?? '').includes('ElectionsLocalMandates')) browserReads.push(request.url())
    })
    await page.goto(ROUTE)
    await waitForPageReady(page)
    expect(browserReads).toEqual([])
  })

  test('a figure leads to its section, written in the address', async ({ page }) => {
    await page.goto(`${ROUTE}?dupa=consilieri`)
    await waitForPageReady(page)

    await page.getByRole('region', { name: 'Cifre-cheie' }).getByRole('link', { name: 'Primari' }).click()
    await expect(page).toHaveURL(/dupa=primarii/u)
    expect(new URL(page.url()).hash).toBe('')
    await expect(page.locator('#mandate-primarii h2')).toBeInViewport()
  })

  test('an unreadable address opens the default question and keeps none of its values', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=nimic&dupa=nimic&judet=XX`)
    await waitForPageReady(page)

    await expect(views(page).getByRole('link', { name: 'Mandate' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('în toată țara')
    // Nothing readable was asked: it is the bare page, under its one canonical address.
    const canonicals = await serverCanonicals(page, `${ROUTE}?tip=nimic&dupa=nimic&judet=XX`)
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0]).toMatch(/\/alegeri\/analize"$/u)
    expect(params(page)).not.toMatchObject({ tip: 'nimic' })
    expect(params(page)).not.toMatchObject({ judet: 'XX' })
  })

  test('a reader’s own question is answered and kept out of the index', async ({ page }) => {
    await page.goto(`${ROUTE}?dupa=judete`)
    await waitForPageReady(page)

    // The address names a section: the page opens on it.
    await expect(page.locator('#mandate-judete h2')).toBeInViewport()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,follow')
    expect(await serverCanonicals(page, `${ROUTE}?dupa=judete`)).toEqual([])
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
  })

  test('București is missing from the figures, said as missing and never as zero', async ({ page }) => {
    await page.goto(`${ROUTE}?judet=B`)
    await waitForPageReady(page)

    await expect(page.getByRole('heading', { level: 1 })).toContainText('în București')
    await expect(page.locator('#mandate-primarii')).toContainText('Nu e încă în date.')
    await expect(page.locator('#mandate-consiliu')).toContainText('Consiliul General al Municipiului București')
    await expect(page.getByText('București: mandatele nu sunt încă în date.')).toBeVisible()
  })

  for (const [section, title] of [
    ['schimbare', 'Cât a câștigat sau a pierdut un partid, la Cameră, 2020–2024'],
    ['prezenta', 'Prezența la prezidențiale, turul 2 față de turul 1, 2025, pe județe'],
  ] as const) {
    test(`Hartă heads ${section} independently of the retained ballot`, async ({ page }) => {
      await page.goto(`${ROUTE}?tip=harta&dupa=${section}&alegere=cj2016`)
      await waitForPageReady(page)
      await expect(page.getByRole('heading', { level: 1 })).toContainText(title)
      await expect(page).toHaveTitle(`Hartă · ${title} — Transparenta.eu`)
    })
  }

  test('the bare Hartă URL serves the 2020 → 2024 pair and keeps it through hydration', async ({ page }) => {
    const path = `${ROUTE}?tip=harta`
    const response = await page.request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(200)
    const selected = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      return ['primarii', 'fluxuri'].map(section => doc.querySelector<HTMLOptionElement>(`#harta-${section} select option[selected]`)?.value)
    }, await response.text())
    expect(selected).toEqual(['2020-2024', '2020-2024'])

    await page.goto(path)
    await waitForPageReady(page)
    await expect(page).toHaveURL(path)
    for (const section of ['primarii', 'fluxuri']) {
      await expect(page.locator(`#harta-${section}`).getByRole('combobox', { name: 'Alegerile comparate' })).toHaveValue('2020-2024')
    }
  })

  test('Hartă lists all six sections and updates both mayoralty tables when the pair changes', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)

    await views(page).getByRole('link', { name: 'Hartă' }).click()
    await expect(page).toHaveURL(/tip=harta/u)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Unde e puternic fiecare partid, în toată țara · Camera 2024')
    await expect(page.getByRole('navigation', { name: 'Secțiunile vederii' }).getByRole('link')).toHaveCount(6)
    await expect(page.getByText('În curând')).toHaveCount(0)
    const mayors = page.locator('#harta-primarii')
    const flows = page.locator('#harta-fluxuri')
    const flowCells = (name: string) => flows.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) }).getByRole('cell')
    const cluj = mayors.locator('tbody tr').filter({ has: page.getByText('Cluj', { exact: true }) })
    await expect(cluj.locator('td')).toHaveText([/100,0\s%/u, '1', '0', '0', '0'])
    await expect(mayors.getByRole('combobox', { name: 'Alegerile comparate' })).toHaveValue('2020-2024')
    await expect(flowCells('Partidul Exemplu B → Partidul Exemplu B')).toHaveText(['Păstrată', '2'])
    await expect(flowCells('—')).toHaveText(['Lipsă', '0'])

    await flows.getByRole('combobox', { name: 'Alegerile comparate' }).selectOption('2016-2024')
    await expect(page).toHaveURL(/pereche=2016-2024/u)
    await expect(mayors.getByRole('combobox', { name: 'Alegerile comparate' })).toHaveValue('2016-2024')
    await expect(cluj.locator('td')).toHaveText([/^0,0\s%$/u, '0', '1', '0', '0'])
    await expect(flowCells('Partidul Exemplu A → Partidul Exemplu B')).toHaveText(['Schimbată', '1'])
    await expect(flowCells('Partidul Exemplu B → Partidul Exemplu B')).toHaveText(['Păstrată', '1'])
    await expect(flowCells('—')).toHaveText(['Lipsă', '0'])
    await expect(flows.getByRole('rowheader', { name: 'Partidul Exemplu A → Partidul Exemplu A' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Cifre-cheie' })).toHaveCount(0)
  })
})

test.describe('Elections analysis — the Curse view, one county at a time', () => {
  test('asks for a county, and a tile reads that county’s races', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=curse`)
    await waitForPageReady(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cât de strânse au fost cursele pentru primărie, într-un județ · locale 2024')
    await expect(page.getByText('Alege un județ mai sus.')).toHaveCount(4)
    await page.getByRole('list', { name: 'Alege un județ' }).getByRole('button', { name: 'Cluj' }).click()
    await expect(page).toHaveURL(/judet=CJ/u)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('în județul Cluj')
    await expect(page.locator('#curse-stranse li')).toHaveCount(10)
  })

  test('a county’s races: the figures and the four sections, with no independent named', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=curse&judet=CJ`)
    await waitForPageReady(page)

    await expect(page.getByRole('region', { name: 'Cifre-cheie' })).toContainText('Curse pentru primărie')
    // Two gap charts render (10-point columns on phones, 5-point from sm up); CSS shows one, and strict mode
    // fails if both are visible.
    await expect(page.locator('#curse-diferente [role="group"]').filter({ visible: true })).toBeVisible()
    await expect(page.locator('#curse-stranse li')).toHaveCount(10)
    await expect(page.locator('#curse-candidati li').filter({ hasText: '10+' })).toHaveCount(1)
    await expect(page.locator('#curse-tip')).toContainText('Comune')
    await expect(page.locator('#curse-stranse')).not.toContainText('INDEPENDENT')
  })
})

test.describe('Elections analysis — the Partide view, the whole country', () => {
  test('reads party results and history once and defers the five mayoral editions until Clasament', async ({ page }) => {
    const reads: string[] = []
    page.on('request', (request) => {
      const operation = /query\s+(Elections\w+)/u.exec(request.postData() ?? '')?.[1]
      if (request.method() === 'POST' && operation) reads.push(operation)
    })
    await page.goto(`${ROUTE}?tip=partide`)
    await waitForPageReady(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cum au votat românii partidele, de la o alegere la alta')
    await expect(page.getByRole('combobox', { name: 'Județul' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Cifre-cheie' })).toContainText('Cel mai votat la Cameră, 2024: PSD')
    // The history (owner, 29 November 2026): the Chamber from 1992, the older lists as on the ballot.
    await expect(page.locator('#partide-timp [role="img"]').first()).toHaveAttribute('aria-label', /SOS România: 2024 \d/u)
    await expect(page.locator('#partide-timp [role="img"]').first()).toHaveAttribute('aria-label', /USL: 2012 58,6\s%/u)
    // The Chamber and the Senate, each from 1992.
    await expect(page.locator('#partide-ponderi [role="img"][aria-label^="1992:"]')).toHaveCount(2)
    // A family across renames and alliances: a striped join from USL 2012 to PSD 2016.
    await expect(page.locator('#partide-timp figure').first().locator('[data-join="usl>psd"]')).toHaveCount(1)
    await expect(page.locator('#partide-fise ul > li')).toHaveCount(9)
    await expect(page.locator('#partide-castiguri').getByText('Doar în 2024: SOS România, POT.', { exact: false }).first()).toBeVisible()
    await expect(page.locator('#partide-ponderi')).not.toContainText('fără București')
    const ranking = page.locator('#partide-clasament')
    await expect(ranking).not.toContainText('Încă nu e în date')
    expect(reads.filter((operation) => operation === 'ElectionsPartyResults')).toHaveLength(1)
    expect(reads.filter((operation) => operation === 'ElectionsPartyHistory')).toHaveLength(1)
    expect(reads).not.toContain('ElectionsLocalMandates')
    expect(reads).not.toContain('ElectionsMayoralties')

    await ranking.scrollIntoViewIfNeeded()
    const table = ranking.getByRole('table')
    await expect(table.getByRole('columnheader')).toHaveText([
      'Partid sau alianță', '2024 (rezultat derivat din voturi)', '2020 (rezultat derivat din voturi)', '2016', '2012', '2004',
    ])
    await expect(table.getByRole('rowheader', { name: 'Fără rezultat' })).toBeVisible()
    expect(reads.filter(operation => operation === 'ElectionsMayoralties')).toHaveLength(5)
    expect(reads.filter(operation => operation === 'ElectionsLocalMandates')).toHaveLength(1)
  })
})

test.describe('Elections analysis — the Prezență view', () => {
  test('the days and abroad for the country, the counties, and one county’s localities at the Chamber', async ({ page }) => {
    const reads: string[] = []
    page.on('request', (request) => {
      const operation = /query\s+(Elections\w+)/u.exec(request.postData() ?? '')?.[1]
      if (request.method() === 'POST' && operation) reads.push(operation)
    })
    await page.goto(`${ROUTE}?tip=prezenta&judet=CJ`)
    await waitForPageReady(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Câți au votat, unde și când, în județul Cluj')
    // A rate only where the API serves one (owner, 29 November 2026): otherwise both counts, with what each takes in.
    // Every national day 1990–2025, grouped by kind of election, one image a kind.
    await expect(page.locator('#prezenta-timp [role="img"]')).toHaveCount(4)
    await expect(page.locator('#prezenta-timp [role="img"][aria-label^="Câți au votat, Europarlamentare"]')).toHaveAttribute('aria-label', /Europarlamentare 2024, [^;]*: 9,44 mil\., rata nu e în date, înscriși pe liste: 18,03 mil\./u)
    await expect(page.locator('#prezenta-timp [role="img"][aria-label^="Câți au votat, Prezidențiale"]')).toHaveAttribute('aria-label', /Prezidențiale 1990, [^;]*: \d+,\d\d mil\./u)
    await expect(page.locator('#prezenta-timp')).toContainText('Registrul cuprinde listele din țară.')
    await expect(page.locator('#prezenta-judete ul[aria-label="Prezidențiale 2025, turul 2"] li')).toHaveCount(42)
    // The tiles carry the served rates, not just the grid.
    await expect(page.locator('#prezenta-judete ul[aria-label="Prezidențiale 2025, turul 2"]').getByRole('button', { name: 'Cluj: 69,61 %' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#prezenta-judete ul[aria-label="Europarlamentare 2024"]').getByRole('button', { name: 'Alba: 55,93 %' })).toBeVisible()
    // No county rate for the local councils: their counties' counts as a table, no map.
    await expect(page.locator('#prezenta-judete ul[aria-label="Locale 2024"]')).toHaveCount(0)
    const local = page.getByRole('table', { name: /^Locale 2024:/u })
    await expect(local.locator('tbody tr')).toHaveCount(42)
    await expect(local.locator('tbody tr', { hasText: 'Cluj' })).toContainText(/312\.271\s*623\.716/u)
    await expect(page.getByRole('table', { name: /^Senat 2020:/u }).getByRole('row', { name: /Cluj/u })).toContainText(/0\s*100/u)
    // Older days with served county rates are maps too: the European election of 2007, the presidential rounds of 2014.
    await expect(page.locator('#prezenta-judete ul[aria-label="Europarlamentare 2007"] li')).toHaveCount(42)
    await expect(page.locator('#prezenta-judete ul[aria-label="Prezidențiale 2014, turul 2"] li')).toHaveCount(42)
    // Every locality stays, as a row of counts; no rate ranking without served rates.
    await expect(page.locator('#prezenta-localitati table tbody tr')).toHaveCount(81)
    await expect(page.locator('#prezenta-localitati tbody tr', { hasText: 'Localitatea Exemplu' })).toContainText(/60\s*100/u)
    await expect(page.locator('#prezenta-localitati [role="img"]')).toHaveCount(0)
    await expect(page.locator('#prezenta-strainatate')).toContainText('Prezidențiale 2025, turul 2')
    await expect(page.locator('#prezenta-tip')).toContainText('API-ul nu dă rate pe localitățile acestui județ')
    expect(reads.filter((operation) => operation === 'ElectionsPlaceTurnout')).toHaveLength(1)
    expect(reads).not.toContain('ElectionsLocalMandates')
  })
})

test.describe('Elections analysis — the Hartă view', () => {
  test('keeps the selected year on a keyboard drill and returns focus to the county on Back', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=harta&dupa=diferente&an=2012&nivel=judete`)
    await waitForPageReady(page)
    const panel = page.locator('#harta-putere')
    await panel.scrollIntoViewIfNeeded()
    const county = panel.getByRole('button', { name: /^Cluj:/u })
    await county.press('Enter')
    await expect(panel.getByRole('heading', { level: 2 })).toBeFocused()
    expect(params(page)).toMatchObject({ tip: 'harta', dupa: 'putere', judet: 'CJ', nivel: 'localitati', an: '2012' })
    await page.goBack()
    await expect(county).toBeFocused()
  })

  test('resolves both sides of the capital border and ignores a drag within Cluj before a stationary click', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(`${ROUTE}?tip=harta&nivel=judete`)
    await waitForPageReady(page)
    await page.locator('#harta-putere').scrollIntoViewIfNeeded()
    const map = page.locator('#harta-putere svg[data-county-map]')
    // To the middle of the screen: scrolled only as far as needed, the capital sits under the phone's quick-actions bar,
    // which takes the pointer until it has slid away.
    await map.evaluate((svg) => svg.scrollIntoView({ block: 'center' }))
    // The shapes load as the map nears the screen: read the points only once the counties are drawn.
    await expect(map.getByRole('button', { name: /^București:/u })).toBeVisible()
    // Screen points for map coordinates: one each side of the capital's border with Ilfov, and one inside Cluj.
    const screen = async (x: number, y: number) =>
      map.evaluate((svg, [px, py]) => {
        const point = new DOMPoint(px, py).matrixTransform((svg as SVGSVGElement).getScreenCTM()!)
        return { x: point.x, y: point.y }
      }, [x, y] as const)
    // The pointer on each side of the capital's border reads that county (behaviour, not the DOM under the point; a
    // hover reads no localities, so the replay needs no locality fixtures for the capital or Ilfov).
    const tooltip = page.locator('#harta-putere [data-county-tooltip] p').first()
    for (const [x, y, name] of [[395.5, 373.9, 'București'], [395.5, 382.9, 'Ilfov']] as const) {
      const point = await screen(x, y)
      await page.mouse.move(point.x, point.y)
      await expect(tooltip).toHaveText(new RegExp(`^${name}:`, 'u'))
    }
    await expect(map.getByRole('button', { name: /^Cluj:/u })).toBeVisible()
    const points = await screen(232.3, 145.5)
    await page.mouse.move(points.x, points.y)
    await page.mouse.down()
    await page.mouse.move(points.x + 9, points.y)
    await page.mouse.move(points.x, points.y)
    await page.mouse.up()
    await expect(map.getByRole('button', { name: /^Cluj:/u })).toBeVisible()
    expect(params(page).judet).toBeUndefined()
    await page.mouse.click(points.x, points.y)
    await expect(page).toHaveURL(/judet=CJ/u)
  })

  test('frames the county, reads two different same-colour localities by coordinate, and follows the pinned place link', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=harta&dupa=diferente&nivel=localitati&intindere=tara`)
    await waitForPageReady(page)
    const panel = page.locator('#harta-diferente')
    const map = panel.locator('[data-uat-map]')
    // Two poles inside the real Cluj outlines. The replay serves synthetic gaps in the same class.
    const national = await mapPoint(map, 1421, 898)
    await page.mouse.click(national.x, national.y)
    await expect(page).toHaveURL(/judet=CJ/u)
    await expect(map).toBeVisible()
    await expect(map).not.toHaveAttribute('viewBox', /^0 0 4000 /u)
    for (const [x, y, gap] of [[1527, 1052, '3,45 puncte'], [1421, 898, '1,75 puncte']] as const) {
      const hit = await mapPoint(map, x, y)
      await page.mouse.move(hit.x, hit.y)
      await expect(panel.locator('[data-uat-tooltip="hover"]')).toContainText(gap)
    }
    const cluj = await mapPoint(map, 1421, 898)
    // Both endpoints are the same locality. The only displaced move is outside the SVG.
    const bounds = (await map.boundingBox())!
    await page.mouse.down()
    await page.mouse.move(bounds.x - 4, cluj.y)
    await page.mouse.move(cluj.x, cluj.y)
    await page.mouse.up()
    await expect(panel.locator('[data-uat-tooltip="pinned"]')).toHaveCount(0)
    await page.mouse.click(cluj.x, cluj.y)
    const link = panel.getByRole('link', { name: 'Pagina localității →' })
    await expect(link).toHaveAttribute('href', '/alegeri/loc/54975')
    await link.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Municipiul Cluj-Napoca')
    await page.goBack()
    await expect(page).toHaveURL(/judet=CJ/u)
    const search = panel.getByRole('searchbox')
    await search.fill('55357')
    const row = panel.getByRole('button', { name: 'Localitatea Exemplu B' })
    await row.press('Enter')
    await expect(link).toBeFocused()
    await expect(link).toHaveAttribute('href', '/alegeri/loc/55357')
    await link.press('Escape')
    await expect(row).toBeFocused()
    await expect(panel.locator('[data-uat-tooltip]')).toHaveCount(0)
  })

  test('maps a party by county and a county’s localities, the Chamber change, the turnout change and the mayor gaps', async ({ page }) => {
    const reads: string[] = []
    page.on('request', (request) => {
      const operation = /query\s+(Elections\w+)/u.exec(request.postData() ?? '')?.[1]
      if (request.method() === 'POST' && operation) reads.push(operation)
    })
    await page.goto(`${ROUTE}?tip=harta&judet=CJ`)
    await waitForPageReady(page)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Unde e puternic fiecare partid, în județul Cluj · Camera 2024')
    // The projected shapes load as the map approaches the viewport.
    await page.locator('#harta-putere').scrollIntoViewIfNeeded()
    // Putere: the Chamber 2024's most voted party by county, then Cluj's localities.
    await expect(page.locator('#harta-putere [data-county-map] [tabindex="0"]')).toHaveCount(42)
    await page.locator('#harta-putere [data-county-map]').getByLabel(/^Cluj:/u).focus()
    await expect(page.locator('#harta-putere [data-county-tooltip] p').first()).toHaveText(/^Cluj: PSD \d+,\d\s% din voturile raportate$/u)
    const power = page.locator('#harta-putere')
    await expect(power.locator('[data-uat-map] g > path')).toHaveCount(2)
    await expect(power.locator('[data-uat-map] a, [data-uat-map] title')).toHaveCount(0)
    await expect(power.getByRole('table', { name: /localități/u }).getByRole('rowheader')).toHaveCount(81)
    // Schimbare and Prezență: change maps by county; the turnout one from the rates the API serves.
    await expect(page.locator('#harta-schimbare [data-county-map]').getByRole('img')).toHaveCount(42)
    await page.locator('#harta-schimbare [data-county-map]').getByLabel(/^Cluj:/u).focus()
    await expect(page.locator('#harta-schimbare [data-county-tooltip] p').first()).toHaveText(/^Cluj: PSD [−+-]?\d+,\d\spp · ponderi din voturile raportate$/u)
    await page.locator('#harta-prezenta [data-county-map]').getByLabel(/^Cluj:/u).focus()
    await expect(page.locator('#harta-prezenta [data-county-tooltip] p').first()).toHaveText(/^Cluj: 55,99\s% → 69,61\s% \(\+13,6\spp\)$/u)
    const mayorRows = page.locator('#harta-primarii tbody tr')
    await expect(mayorRows).toHaveCount(81)
    // The default pair is 2020 → 2024.
    await expect(page.locator('#harta-primarii').getByRole('combobox', { name: 'Alegerile comparate' })).toHaveValue('2020-2024')
    await expect(mayorRows.filter({ hasText: 'Localitatea Exemplu' }).locator('td')).toHaveText(['Partidul Exemplu B', 'Partidul Exemplu B', 'Păstrată'])
    // Diferențe: Cluj's localities from its mayor races.
    await expect(page.locator('#harta-diferente [data-uat-map] g > path')).toHaveCount(2)
    await expect(page.getByText('Nu am putut citi', { exact: false })).toHaveCount(0)
    expect(reads.filter((operation) => operation === 'ElectionsChamberCounties')).toHaveLength(2)
    expect(reads.filter((operation) => operation === 'ElectionsLocalityMap')).toHaveLength(2)
    expect(reads).not.toContain('ElectionsLocalMandates')
  })

  test('maps the older elections: a county-council year, and a presidential round by candidate, named in the browser only', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=harta&alegere=cj2016`)
    await waitForPageReady(page)
    await page.locator('#harta-putere').scrollIntoViewIfNeeded()
    await expect(page.locator('#harta-putere [data-county-map] [tabindex="0"]')).toHaveCount(42)
    await page.locator('#harta-putere [data-county-map]').getByLabel(/^Cluj:/u).focus()
    await expect(page.locator('#harta-putere [data-county-tooltip] p').first()).toHaveText(/^Cluj: PSD \d+,\d\s% din voturile raportate$/u)

    // A kind opens its newest election, and the address loses the candidate's place.
    await page.locator('#harta-putere').getByRole('radio', { name: 'Președinte' }).click()
    await expect(page).toHaveURL(/alegere=p2025b/u)
    expect(params(page).candidat).toBeUndefined()
    await expect(page.locator('#harta-putere').getByRole('combobox', { name: 'Candidatul' }).locator('option')).toHaveCount(2)
    await expect(page.locator('#harta-putere [data-county-map] [tabindex="0"]')).toHaveCount(42)

    // The server's HTML for a presidential round names nobody, and a candidate's place is read as written (no 307).
    const NAMES = /nicu[sș]or|simion|ponta|lasconi|antonescu|georgescu|~independent/iu
    const round = await page.request.get(`${ROUTE}?tip=harta&alegere=p2025b&candidat=2`, { maxRedirects: 0 })
    expect(round.status()).toBe(200)
    expect(await round.text()).not.toMatch(NAMES)

    // A candidate's place is that round's alone: another election drops it, the party stays.
    await page.goto(`${ROUTE}?tip=harta&alegere=p2025b&candidat=2&partid=psd`)
    await waitForPageReady(page)
    await expect(page.locator('#harta-putere').getByRole('combobox', { name: 'Candidatul' })).toHaveValue('2')
    await page.locator('#harta-putere').getByRole('radio', { name: 'Camera' }).click()
    await expect(page).toHaveURL(/alegere=c2024/u)
    expect(params(page).candidat).toBeUndefined()
    expect(params(page).partid).toBe('psd')
  })
})

test.describe('Elections analysis — the touch map', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })

  test('taps the visible edge of Cluj-Napoca and follows its pinned link', async ({ page }) => {
    await page.goto(`${ROUTE}?tip=harta&dupa=diferente&nivel=localitati&judet=CJ`)
    await waitForPageReady(page)
    const panel = page.locator('#harta-diferente')
    await panel.scrollIntoViewIfNeeded()
    const zoomIn = panel.getByRole('button', { name: 'Apropie', exact: true })
    for (let step = 0; step < 3; step++) await zoomIn.tap()
    const map = panel.locator('[data-uat-map]')
    // At 8×, the city's northwest polygon is still visible at the bottom right. Its label point is outside.
    const edge = await mapPoint(map, 1398, 878)
    const label = await mapPoint(map, 1421, 898)
    const bounds = (await map.boundingBox())!
    expect(label.x).toBeGreaterThan(bounds.x + bounds.width)
    expect(edge.x).toBeLessThan(bounds.x + bounds.width)
    expect(edge.y).toBeLessThan(bounds.y + bounds.height)
    await page.touchscreen.tap(edge.x, edge.y)
    const link = panel.locator('[data-uat-tooltip="pinned"]').getByRole('link', { name: 'Pagina localității →' })
    await expect(link).toHaveAttribute('href', '/alegeri/loc/54975')
    await expect(link).toBeInViewport()
    await link.tap()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Municipiul Cluj-Napoca')
  })
})

test.describe('Elections analysis — the referendums', () => {
  test('the Referendumuri view: each question with its validity as published, the „Da” map, the turnout counts', async ({ page }) => {
    const reads: string[] = []
    page.on('request', (request) => {
      const operation = /query\s+(Elections\w+)/u.exec(request.postData() ?? '')?.[1]
      if (request.method() === 'POST' && operation) reads.push(operation)
    })
    const server = await page.request.get(`${ROUTE}?tip=referendum`)
    expect(server.status()).toBe(200)
    await page.goto(`${ROUTE}?tip=referendum`)
    await waitForPageReady(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ce au hotărât românii la referendumuri, 1991–2019')
    const results = page.locator('#referendum-rezultate')
    // The replay's events list is an older 20-event catalogue without the referendums, so the validity reads „nu e în
    // date" here; the page's unit tests hold the marks, and the deployed check reads them from the live list.
    await expect(results.getByText(/^Da \d+,\d\s%$/u)).toHaveCount(10)
    await expect(results.getByText(/^„Sunteți de acord/u).first()).toBeVisible()
    await expect(page.locator('#referendum-harta [data-county-map] [role="img"]')).toHaveCount(42)
    // Shaded from the „Da” shares, not only outlined: a map of grey or dashed counties would not pass.
    expect(await page.locator('#referendum-harta [role="img"] path[class*="fill-choropleth"]').count()).toBeGreaterThan(40)
    const answer = page.locator('#referendum-harta')
    const cluj = answer.getByRole('img', { name: /^Cluj: Da /u })
    await cluj.focus()
    await expect(answer.locator('[data-county-tooltip]')).toHaveText(await cluj.getAttribute('aria-label') ?? '')
    await expect(answer.locator('[data-county-map] a, [data-county-map] [role="button"]')).toHaveCount(0)
    // 2019: counties without a served rate: a table of counts, no rate map.
    await expect(page.locator('#referendum-prezenta').getByRole('table')).toBeVisible()
    await expect(page.locator('#referendum-prezenta [data-county-map]')).toHaveCount(0)
    // 2018: a served rate per county, drawn as a map; the choice is in the address.
    // One question picker, above the map and the turnout.
    await expect(page.getByRole('radiogroup', { name: 'Referendumul' })).toHaveCount(1)
    await page.getByRole('radiogroup', { name: 'Referendumul' }).getByRole('radio', { name: '2018' }).click()
    await expect(page).toHaveURL(/referendum=r2018/u)
    await expect(page.locator('#referendum-prezenta [data-county-map] [role="img"]')).toHaveCount(42)
    expect(await page.locator('#referendum-prezenta [role="img"] path[class*="fill-choropleth"]').count()).toBeGreaterThan(40)
    expect(reads.filter((operation) => operation === 'ElectionsReferendums')).toHaveLength(1)
  })
})

test.describe('Elections analysis — the Curse years', () => {
  test('an older year draws its ranked races; a year the source does not rank is dashed and reads nothing', async ({ page }) => {
    const reads: { operation: string; occurrence?: string }[] = []
    page.on('request', (request) => {
      const body = request.postData() ?? ''
      const operation = /query\s+(Elections\w+)/u.exec(body)?.[1]
      if (request.method() === 'POST' && operation) reads.push({ operation, occurrence: (JSON.parse(body) as { variables?: { occurrenceKey?: string } }).variables?.occurrenceKey })
    })
    // A canonical year link answers at once: the router reads `an=2012` as a number and writes it back bare.
    expect((await page.request.get(`${ROUTE}?tip=curse&judet=CJ&an=2012`, { maxRedirects: 0 })).status()).toBe(200)
    await page.goto(`${ROUTE}?tip=curse&judet=CJ&an=2012`)
    await waitForPageReady(page)
    await expect(page.getByRole('radiogroup', { name: 'Anul' }).getByRole('radio', { name: '2012' })).toHaveAttribute('aria-checked', 'true')
    await expect(page.locator('#curse-stranse ol li').first()).toBeVisible()
    expect(reads.filter((read) => read.operation === 'ElectionsCountyMayorRaces').map((read) => read.occurrence)).toContain('ro:local:2012:2012-06-10')

    reads.length = 0
    await page.getByRole('radiogroup', { name: 'Anul' }).getByRole('radio', { name: '2016' }).click()
    await expect(page).toHaveURL(/an=2016/u)
    await expect(page.getByText('Încă nu e în date')).toHaveCount(4)
    expect(params(page).judet).toBe('CJ')
    expect(reads.filter((read) => read.operation === 'ElectionsCountyMayorRaces')).toHaveLength(0)
  })
})

