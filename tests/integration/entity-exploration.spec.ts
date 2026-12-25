/**
 * Entity Exploration Flow
 *
 * Tests the user journey of searching for entities,
 * viewing entity details, and exploring budget data.
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'
import { mockMapReads } from '../utils/map-mocks'

// The map's grouped-series read, answered from the dev API's recorded answers (TEST-001).
test.beforeEach(async ({ page }) => {
  await mockMapReads(page)
})

test.describe('Entity Exploration Flow', () => {
  test.beforeEach(async ({ mockApi }) => {
    // Mock entity search results
    await mockApi.mockGraphQL('SearchEntities', 'shared/search-cluj')
    // The field asks the laws' own search beside its own; these tests are about the field's own rows.
    await mockApi.mockGraphQL('SearchFieldLaws', 'shared/search-field-laws-none')

    // Mock the redesign entity metadata and budget operations.
    await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata')
    await mockApi.mockGraphQL('GetEntityBudget', 'entity-budget')

    // The redesign client fetches expense and income pages concurrently.
    await mockApi.mockGraphQL(
      'GetEntityLineItems',
      ['entity-line-items-expense', 'entity-line-items-income'],
    )

    // Mock entity names lookup
    await mockApi.mockGraphQL('EntityNames', 'entity-names')

    // Mock reports exposed by the redesign API.
    await mockApi.mockGraphQL('GetEntityReports', 'entity-reports')
    await mockApi.mockGraphQL('GetEntityLatestExecutionMonth', 'shared/entity-latest-execution-month')

    // Mock preferred UAT route data used by /primarie/$cui
    await mockApi.mockGraphQL(
      'EntitySubordinateRanking',
      'challenge-entity-subordinates-redesign',
    )
    await mockApi.mockGraphQL(
      'GetEntityRelationships',
      'entity-relationships',
    )
    await mockApi.mockGraphQL(
      'GetExecutionLineItemsAnalytics',
      'challenge-category-evolution',
    )
    // The entity page's 2025 UAT population (TEST-001): the dev API's answer of 2026-11-25, cut to Cluj-Napoca's cell.
    await mockApi.mockGraphQL('MapPopulation', 'map-population-uat-2025')
  })

  // The page scrolls down, never sideways: the primarie layout's column may shrink to a 320px phone (owner, 6 Dec 2026).
  test.describe('on a 320px phone', () => {
    test.use({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true })

    test('the primarie page is no wider than the screen', async ({ page, mockApi }) => {
      if (mockApi.mode === 'live') {
        test.skip()
        return
      }
      // Scrolling the whole page mounts a filter whose entity list is read in the browser; it is not under test here.
      await mockApi.mockGraphQL('BudgetEntityOptions', 'budget-entity-options-empty')
      await page.goto('/primarie/4305857?year=2025')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15000 })
      await waitForHydration(page)
      for (let y = 0; y < 12000; y += 800) await page.evaluate((top) => window.scrollTo(0, top), y)
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
    })
  })

  test('user can search for an entity and view its details', async ({ page, mockApi }) => {
    // Skip in live mode for now (fixtures need to be recorded first)
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }

    // Navigate to the main page
    await page.goto('/')

    // Wait for main heading to appear
    await expect(
      page.getByRole('heading', { name: /pe înțeles|made clear/i, level: 1 })
    ).toBeVisible({ timeout: 10000 })

    await waitForHydration(page)

    // Find the entity search combobox
    const searchInput = page.getByRole('combobox', { name: /primării, firme, legi|town halls, firms, laws/i })
    await expect(searchInput).toBeVisible({ timeout: 5000 })

    // Search for Cluj
    await searchInput.fill('Cluj')

    // Wait for search results to appear
    await expect(
      page.getByText(/Cluj-Napoca/i).first()
    ).toBeVisible({ timeout: 5000 })

    // Click on the first result and wait for the route transition it owns.
    const firstResult = page.getByRole('option', {
      name: /MUNICIPIUL CLUJ-NAPOCA|Cluj-Napoca/i,
    }).first()
    await expect(firstResult).toBeVisible({ timeout: 5000 })

    await Promise.all([
      page.waitForURL('**/entities/4305857'),
      firstResult.click(),
    ])

    // Verify the budget analysis page loaded.
    await expect(
      page.getByText(/distribuția cheltuielilor|spending breakdown/i).first()
    ).toBeVisible({ timeout: 10000 })
  })

  test('entity details page loads with spending breakdown', async ({ page, mockApi }) => {
    if (mockApi.mode === 'live') {
      test.skip()
      return
    }

    // Navigate directly to entity page
    await page.goto('/entities/4305857')

    // Wait for the refactored budget analysis section to appear.
    await expect(
      page.getByText(/distribuția cheltuielilor|spending breakdown/i).first()
    ).toBeVisible({ timeout: 10000 })

    // Verify main content area is present
    await expect(page.getByRole('main').first()).toBeVisible()

    // Verify navigation is accessible
    await expect(
      // The app footer: the old footer's "Produs" navigation went with it, and
      // the new one has a single nav whose name follows the locale. Not
      // `contentinfo` — the footer sits inside the shell's `main`, which strips
      // the landmark role.
      page.locator('footer').first()
    ).toBeVisible()
  })

  test('handles loading states gracefully', async ({ page, mockApi }) => {
    if (mockApi.mode !== 'mock') {
      test.skip()
      return
    }

    // Re-mock with delay to test loading state
    await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata', {
      delay: 1500,
    })

    await page.goto('/entities/4305857')

    // Eventually, the refactored budget analysis section should load.
    await expect(
      page.getByText(/distribuția cheltuielilor|spending breakdown/i).first()
    ).toBeVisible({ timeout: 10000 })
  })
})

test.describe('Entity Exploration - Error Handling', () => {
  test('handles API errors gracefully', async ({ page, mockApi }) => {
    if (mockApi.mode !== 'mock') {
      test.skip()
      return
    }

    // Mock error response
    await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata', {
      status: 500,
    })

    await page.goto('/entities/4305857')

    // Page should still render with navigation (graceful degradation)
    await expect(
      // The app footer: the old footer's "Produs" navigation went with it, and
      // the new one has a single nav whose name follows the locale. Not
      // `contentinfo` — the footer sits inside the shell's `main`, which strips
      // the landmark role.
      page.locator('footer').first()
    ).toBeVisible({ timeout: 10000 })

    // Page should not be completely blank - body has content
    const bodyContent = await page.locator('body').textContent()
    expect(bodyContent?.length).toBeGreaterThan(100)
  })

  test('answers 404 for a code nobody holds', async ({ page, mockApi }) => {
    test.skip(mockApi.mode !== 'mock')

    const response = await page.goto('/entities/999999991')

    expect(response?.status()).toBe(404)
    // The page still works. The app footer, not `contentinfo`: it sits inside the shell's `main`, which strips the
    // landmark role.
    await expect(page.locator('footer').first()).toBeVisible({ timeout: 10000 })
  })

  test('moves a code that is no institution to its own page, in one step', async ({ request, mockApi }) => {
    test.skip(mockApi.mode !== 'mock')

    // The procurement view: the others also read budget lines, before the page knows the code is no institution.
    const [page, english, markdown, municipality] = await Promise.all(
      ['/entities/9999999999?year=2025', '/entities/9999999999?lang=en', '/entities/9999999999.md', '/primarie/9999999999?view=contracts'].map((path) => request.get(path, { maxRedirects: 0 })),
    )

    expect([page, english, markdown, municipality].map((response) => [response.status(), response.headers()['location']])).toEqual([
      [301, '/companies/9999999999'],
      [301, '/companies/9999999999?lang=en'],
      [301, '/companies/9999999999.md'],
      [301, '/companies/9999999999'],
    ])
    expect(await page.text()).toBe('')
  })
})
