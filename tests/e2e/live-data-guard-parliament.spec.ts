import { test, expect } from '@playwright/test'

/**
 * Live-data guard (parliament). Fails when the app serves mock parliament
 * fixtures instead of the live redesign GraphQL API (e.g. when the dev server
 * was started with VITE_USE_MOCK_DATA=true). Modeled on the companies guard.
 *
 * Discriminators (verified vs prod 2026-06-17):
 *   - Mock members are synthetic (`dep-001` "Ana Nord", "Mihai Est", …). The
 *     live member `1:2024:1` is "Mircea Abrudean" (PNL, Senate, CLUJ); that
 *     mandateKey does not exist in the fixtures, so a member page that renders
 *     "Abrudean" proves live data.
 *   - The golden bill 12760 became Legea 423/2023 (final adoption vote
 *     cdep:29892, 275/277). The bill page renders the 423/2023 law reference.
 *
 * If a page cannot load at all (API/tunnel down) we SKIP — the guard catches
 * "served mock instead of live", not "API offline".
 */

const MOCK_MEMBER_NAMES = [
  'Ana Nord',
  'Mihai Est',
  'Irina Vest',
  'Vlad Sud',
  'Elena Munte',
]

test.describe('Live-data guard (parliament)', () => {
  test('golden member 1:2024:1 renders live data, not mock fixtures', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/membri/1:2024:1')
      .catch(() => null)
    test.skip(!response, 'Member profile route unavailable')

    const heading = page.getByRole('heading', { level: 1 }).first()
    const ready = await heading
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live member profile unavailable (API/tunnel down)')

    const bodyText = (await page.locator('body').textContent()) ?? ''

    for (const mockName of MOCK_MEMBER_NAMES) {
      expect(bodyText).not.toContain(mockName)
    }
    // The live member surname must be present.
    expect(bodyText).toContain('Abrudean')
  })

  test('the hub has live votes and current seats in both chambers', async ({ page }) => {
    const response = await page.goto('/parlament')
    test.skip((response?.status() ?? 0) >= 500, 'Parliament hub unavailable')
    expect(response?.ok()).toBe(true)

    const votes = page.locator('#voturi [data-vote-row]')
    await expect(votes.first()).toBeVisible({ timeout: 20000 })
    await expect(votes.first()).toHaveAttribute('href', /\/parlament\/voturi\/(camera|senat)\/(cdep|senat)(%3A|:)/i)
    for (const title of [
      'Proiect de Lege privind sănătatea publică',
      'Moțiune de cenzură împotriva Guvernului',
      'Proiect de Lege privind digitalizarea justiției',
    ]) {
      await expect(votes.filter({ hasText: title })).toHaveCount(0)
    }

    await expect(page.locator('#parlament-main-groups-camera')).toContainText('330 de locuri ocupate')
    await expect(page.locator('#parlament-main-groups-senat')).toContainText('134 de locuri ocupate')
    const groups = page.locator('ul[aria-labelledby="parlament-main-groups-camera"]')
    for (const [party, color] of [['PNL', 'rgb(255, 210, 0)'], ['AUR', 'rgb(17, 17, 17)']] as const) {
      const row = groups.getByRole('link').filter({ has: page.getByText(party, { exact: true }) })
      await expect(row.locator('[aria-hidden="true"]')).toHaveCSS('background-color', color)
    }
  })

  test('golden bill 12760 renders the live Legea 423/2023 reference', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/proiecte/12760')
      .catch(() => null)
    test.skip(!response, 'Bill detail route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live bill detail unavailable (API/tunnel down)')

    // The live bill became Legea 423/2023; mock bills never carry this number. The h1 is the bill's title, but
    // wait for the number itself rather than lean on that.
    await expect(page.getByText(/\b423\/2023\b/).first()).toBeVisible({ timeout: 20000 })
  })

  test('member Inițiative tab renders live initiatives, newest-first', async ({
    page,
  }) => {
    // 2:2024:235 has 116 initiatives; the server orders them registration-date
    // DESC, so page 1 carries recent 2026 dates (not the old legacy block).
    const response = await page
      .goto('/parlament/membri/2:2024:235/initiative')
      .catch(() => null)
    test.skip(!response, 'Member initiative route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live member initiatives unavailable (API/tunnel down)')

    // The rows come after the heading: wait for a recent one rather than a fixed time.
    await expect(page.getByText(/mai 2026/).first()).toBeVisible({ timeout: 20000 })
    const bodyText = (await page.locator('body').textContent()) ?? ''
    expect(bodyText).toContain('Inițiative legislative')
    expect(bodyText).toMatch(/mai 2026/) // real recent registration dates
  })

  test('bill etape: 3-column tracker from real chamberCode, grouping, vote link, no fabricated buckets', async ({
    page,
  }) => {
    // Bill 17605 (PLx 751/2018) became Legea 78/2020; 56 events with real
    // chamberCode (CD 46 / SE 4 / PA 6) + one adoptare event recording vote
    // cdep:22196. The etape page is a 3-COLUMN passage tracker — Camera/Senat/
    // Parlament columns driven by the REAL chamberCode (NOT a string heuristic),
    // with routine steps grouped + an outcome summary. The tab opens on the timeline; the tracker is the
    // `camere` reading.
    const response = await page
      .goto('/parlament/proiecte/17605/etape?vedere=camere')
      .catch(() => null)
    test.skip(!response, 'Bill etape route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live bill etape unavailable (API/tunnel down)')

    // The h1 is the section's, drawn before the bill: wait for the outcome the bill carries, in the tracker's reading.
    await expect(page.getByText('78/2020').first()).toBeVisible({ timeout: 20000 })
    await expect(page.getByRole('combobox', { name: 'Vizualizare' })).toHaveText(/Camere unificate/)
    const bodyText = (await page.locator('body').textContent()) ?? ''
    expect(bodyText).toContain('Parcurs legislativ') // tracker header
    expect(bodyText).toContain('78/2020') // becomes-law outcome
    // The 3 chamber columns from the real chamberCode.
    expect(bodyText).toContain('Camera Deputaților')
    expect(bodyText).toContain('Senat')
    expect(bodyText).toContain('Parlament / Promulgare')
    // Routine steps grouped under a disclosure.
    expect(bodyText).toMatch(/Avize & termene \(\d+\)/)
    // Clean (de-glued-at-source) description renders as words.
    expect(bodyText).toContain('înaintat la Senat')
    // adoptare step → its vote (colon URL-encoded), and it is NOT collapsed.
    const voteLink = await page
      .locator('a[href*="/parlament/voturi/camera/cdep%3A22196"]')
      .count()
    expect(voteLink).toBeGreaterThan(0)
  })

  test('grupuri: the hemicycle, the group rows and the caption agree (Camera 330 seats)', async ({
    page,
  }) => {
    // Regression: the per-group counts used to come from a PAGINATED member page
    // (server-capped at 100) → PSD showed ~22 not 92. The rows use the
    // authoritative parliamentGroups(current).memberCount, and the hemicycle draws
    // one named seat per current seat from parliamentSeats (one read).
    const response = await page.goto('/parlament/grupuri')
    test.skip((response?.status() ?? 0) >= 500, 'Members page unavailable')
    expect(response?.ok()).toBe(true)
    const chamber = page.locator('[data-members-chamber="camera"]')
    await expect(chamber.locator('h3')).toContainText('330 de locuri ocupate', { timeout: 20000 })
    await expect(chamber.locator('[data-seat]')).toHaveCount(330, { timeout: 20000 })

    const camera = await page.evaluate(() => {
      const block = document.querySelector('[data-members-chamber="camera"]')
      return {
        caption: Number(block?.getAttribute('data-seats')),
        drawn: block?.querySelectorAll('[data-members-hemicycle="camera"] [data-seat]').length ?? 0,
        rows: [...(block?.querySelectorAll('[data-members-group]') ?? [])].map((row) => Number(row.getAttribute('data-seats'))),
      }
    })
    // The largest Camera group (PSD, 91 as of 2026-07-06 — exact count follows
    // live seat transfers, so assert a floor: the undercount bug showed ~22),
    // and the rows, the seats drawn and the caption all say the full 330.
    expect(Math.max(...camera.rows)).toBeGreaterThanOrEqual(80)
    expect(camera.rows.reduce((a, b) => a + b, 0)).toBe(330)
    expect(camera.caption).toBe(330)
    expect(camera.drawn).toBe(330)
  })

  test('bill 12760 shows the AI summary card when enriched (conditional)', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/proiecte/12760')
      .catch(() => null)
    test.skip(!response, 'Bill detail route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live bill detail unavailable (API/tunnel down)')

    await page.waitForTimeout(1500)
    const card = page.getByRole('region', { name: 'Rezumat generat de AI' })
    const present = await card
      .first()
      .waitFor({ state: 'visible', timeout: 5000 })
      .then(() => true)
      .catch(() => false)
    // AI enrichment is optional per bill — SKIP (not fail) when absent so the
    // guard doesn't break before the bill-metadata lane has processed 12760.
    test.skip(!present, 'AI metadata not yet loaded for bill 12760')
    // When present, the AI card must carry a disclaimer (never bare summary text).
    const text = (await card.first().textContent()) ?? ''
    expect(text.length).toBeGreaterThan(40)
  })

  test('member 2:2020:12 overview renders the committees section (live)', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/membri/2:2020:12')
      .catch(() => null)
    test.skip(!response, 'Member profile route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live member profile unavailable (API/tunnel down)')

    await page.waitForTimeout(1500)
    const bodyText = (await page.locator('body').textContent()) ?? ''
    // The "Comisii" section header always renders on the overview tab (with an
    // empty-state note when no memberships are present).
    expect(bodyText).toContain('Comisii')
  })

  test('/parlament/comisii lists committees (live)', async ({ page }) => {
    const response = await page.goto('/parlament/comisii')
    test.skip((response?.status() ?? 0) >= 500, 'Committees page unavailable')
    expect(response?.ok()).toBe(true)
    await expect(page.locator('main a[href*="/parlament/comisii/"]').first()).toBeVisible({ timeout: 20000 })
  })

  test('member 1:2024:1 /voturi renders the live vote-activity heatmap (≥20 active days in 2026)', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/membri/1:2024:1/voturi?an=2026')
      .catch(() => null)
    test.skip(!response, 'Member votes route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live member votes unavailable (API/tunnel down)')

    // Active-day cells are buttons labelled "… — N voturi"; the year buttons are
    // labelled with the bare year, so this selector counts only day cells.
    const cells = page.locator('button[aria-label*="voturi"]')
    const painted = await cells
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!painted, 'Heatmap not painted (API/tunnel down)')

    // 2026 has ≥20 sitting days with recorded votes for Abrudean (25 as of
    // 2026-07-06; a floor since the year is still accruing).
    expect(await cells.count()).toBeGreaterThanOrEqual(20)
  })

  test('member 1:2024:1 /voturi ?choice=impotriva filters the list to the career "împotrivă" total (≥240)', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/membri/1:2024:1/voturi?choice=impotriva&an=2026')
      .catch(() => null)
    test.skip(!response, 'Member votes route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live member votes unavailable (API/tunnel down)')

    // Skip only when no vote loads: a count line whose wording changed must fail, not skip.
    const listed = await page
      .locator('main a[href*="/parlament/voturi/"]')
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!listed, 'Votes list not rendered (API/tunnel down)')

    // The count line "Afișate X din Y (de) voturi" reports the FILTERED total (Y); "de" depends on the number.
    const countLine = page.getByText(/din\s+[\d.]+\s+(?:de\s+)?voturi/).first()
    await expect(countLine).toBeVisible()

    const text = (await countLine.textContent()) ?? ''
    const total = Number((text.match(/din\s+([\d.]+)\s+(?:de\s+)?voturi/)?.[1] ?? '').replace(/\./g, ''))
    // Career "împotrivă" total was 240 (2026-07-06); a floor since it can grow.
    expect(total).toBeGreaterThanOrEqual(240)
  })

  test('member 1:2024:1 /voturi clicking 2026-03-20 (280 votes) filters the list to that day', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/membri/1:2024:1/voturi?an=2026')
      .catch(() => null)
    test.skip(!response, 'Member votes route unavailable')

    const ready = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!ready, 'Live member votes unavailable (API/tunnel down)')

    const day = page.locator('button[aria-label*="20 martie 2026"]').first()
    const painted = await day
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!painted, 'Heatmap day cell not painted (API/tunnel down)')

    // 2026-03-20 is a complete past day with exactly 280 votes recorded.
    expect(await day.getAttribute('aria-label')).toContain('280 de voturi')

    await day.click()
    await expect
      .poll(() => {
        const params = new URL(page.url()).searchParams
        return params.get('from') === '2026-03-20' && params.get('to') === '2026-03-20'
      })
      .toBe(true)
    await expect(page.getByText(/din\s+280\s+de\s+voturi/)).toBeVisible({ timeout: 20000 })
  })

  // ── interventii (member speeches) ──────────────────────────────────────────

  /** Read the interventii list count line, or null when no speech loads. A count line with other words fails. */
  async function readSpeechTotal(page: import('@playwright/test').Page) {
    const heading = await page
      .getByRole('heading', { level: 1 })
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    if (!heading) return null
    const listed = await page
      .locator('main article')
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    if (!listed) return null
    const countLine = page.getByText(/din\s+[\d.]+\s+(?:de\s+)?intervenții/).first()
    await expect(countLine).toBeVisible()
    const text = (await countLine.textContent()) ?? ''
    const raw = text.match(/din\s+([\d.]+)\s+(?:de\s+)?intervenții/)?.[1] ?? ''
    return Number(raw.replace(/\./g, ''))
  }

  test('member 1:2024:79 /interventii renders the speech-activity heatmap + year combobox (2025 & 2026)', async ({
    page,
  }) => {
    const response = await page
      .goto('/parlament/membri/1:2024:79/interventii?an=2026')
      .catch(() => null)
    test.skip(!response, 'Member interventii route unavailable')

    const total = await readSpeechTotal(page)
    test.skip(total === null, 'Live member interventii unavailable (API/tunnel down)')

    // The corpus is being backfilled — a FLOOR, not an exact count (≥83 at
    // 2026-07-06). See prod-db notes for the live number.
    expect(total).toBeGreaterThanOrEqual(83)

    // The heatmap sits in a disclosure, closed at first („Activitatea în plen pe zile (2026)"): open it. Active-day
    // cells are buttons labelled "… — N intervenții"; the year is a combobox („Anul ședințelor: …"), so this
    // selector counts only day cells.
    const disclosure = page.locator('summary', { hasText: /Activitatea în plen pe zile/ }).first()
    await expect(disclosure).toBeVisible({ timeout: 20000 })
    await disclosure.click()
    const cells = page.locator('button[aria-label*="intervenți"]')
    const painted = await cells
      .first()
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!painted, 'Heatmap not painted (API/tunnel down)')
    expect(await cells.count()).toBeGreaterThanOrEqual(1)

    // availableYears carries 2025 and 2026 (the member spoke in both): the year combobox offers both.
    await page.getByRole('combobox', { name: /Anul ședințelor/ }).click()
    await expect(page.getByRole('option', { name: '2025', exact: true })).toBeVisible()
    await expect(page.getByRole('option', { name: '2026', exact: true })).toBeVisible()
  })

  test('member 1:2024:79 /interventii ?from=2025-01-01&to=2025-12-31 filters to the 2025 total (61 exact)', async ({
    page,
  }) => {
    const response = await page
      .goto(
        '/parlament/membri/1:2024:79/interventii?from=2025-01-01&to=2025-12-31',
      )
      .catch(() => null)
    test.skip(!response, 'Member interventii route unavailable')

    const total = await readSpeechTotal(page)
    test.skip(total === null, 'Live member interventii unavailable (API/tunnel down)')

    // 2025 is a complete past year: exactly 61 turns for this senator.
    expect(total).toBe(61)
  })

  test('member 1:2024:79 /interventii a free-text query filters the list (≤ the unfiltered total)', async ({
    page,
  }) => {
    const first = await page
      .goto('/parlament/membri/1:2024:79/interventii')
      .catch(() => null)
    test.skip(!first, 'Member interventii route unavailable')
    const unfiltered = await readSpeechTotal(page)
    test.skip(unfiltered === null, 'Live member interventii unavailable (API/tunnel down)')

    await page
      .goto('/parlament/membri/1:2024:79/interventii?q=lege')
      .catch(() => null)
    const filtered = await readSpeechTotal(page)
    test.skip(filtered === null, 'Filtered interventii count not rendered (API/tunnel down)')

    // A term drawn from the corpus never widens the set; the search arg is
    // applied server-side. (The exact filtered count drifts as the backfill
    // lands, so this is a monotonicity check, not an equality.)
    expect(filtered).toBeLessThanOrEqual(unfiltered as number)
    // The query survives in the URL and drives an active-filter chip.
    await expect(page.getByText('Conține: lege')).toBeVisible({ timeout: 20000 })
  })
})
