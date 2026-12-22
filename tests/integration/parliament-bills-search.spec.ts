/**
 * Integration tests for the bills list, `/parlament/proiecte` (design C, "by stage", 9 Dec 2026): the stage tiles with
 * their exact counts, the debounced search, the filter sheet with its chips, and old addresses.
 *
 * Route: /parlament/proiecte (it was /parlament?tab=proiecte, which answers 301)
 * GraphQL is mocked (fixtures under tests/fixtures/parliament-bills-search-flow/).
 * `ParliamentBillsList` answers are keyed by the exact `filter` variable (q → {q:{contains}}, billType guvern →
 * 'government', a stage → {status:{in:[…]}}); `ParliamentBillStatusCounts` by the filter without the stage.
 */

import { test, expect } from '../utils/integration-base'
import { waitForPageReady } from '../utils/test-helpers'
import type { MockApiFixture } from '../utils/types'

const ROUTE = '/parlament/proiecte'

async function setupMocks(mockApi: MockApiFixture): Promise<void> {
  await mockApi.mockGraphQL('ParliamentBillsList', 'bills-list-q', { variables: { filter: { q: { contains: 'buget' } } } })
  await mockApi.mockGraphQL('ParliamentBillsList', 'bills-list-guvern', { variables: { filter: { billType: { eq: 'government' } } } })
  await mockApi.mockGraphQL('ParliamentBillsList', 'bills-list-promulgated', { variables: { filter: { status: { in: ['promulgated'] } } } })
  await mockApi.mockGraphQL('ParliamentBillsList', 'bills-list')
  await mockApi.mockGraphQL('ParliamentBillStatusCounts', 'counts-q', { variables: { filter: { q: { contains: 'buget' } } } })
  await mockApi.mockGraphQL('ParliamentBillStatusCounts', 'counts')

  // The filters' groups and the data's date (TEST-001): the dev API's answers of 2026-11-25. The current
  // groups first: the matcher compares only the keys it is given.
  for (const [chamber, name] of [['camera_deputatilor', 'cdep'], ['senat', 'senat']] as const) {
    await mockApi.mockGraphQL('ParliamentGroups', `groups-${name}-current`, { variables: { legislature: '2024', chamber, current: true } })
    await mockApi.mockGraphQL('ParliamentGroups', `groups-${name}`, { variables: { legislature: '2024', chamber } })
  }
  await mockApi.mockGraphQL('ParliamentDataFreshness', 'data-freshness')
}

const stageTiles = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Stadiu' })
// The rows are in the DOM twice (a table from `lg`, compact rows below it): the one on screen.
const shown = (page: import('@playwright/test').Page, text: string) => page.getByText(text).filter({ visible: true })

test.describe('Bills list — stages, search and filter sheet', () => {
  test.beforeEach(async ({ mockApi }) => {
    await setupMocks(mockApi)
  })

  test('the stage tiles carry the exact counts, and a bill with no date says so', async ({ page }) => {
    const duplicateReads: string[] = []
    page.on('request', (request) => {
      if (!request.url().includes('/graphql')) return
      const operation = request.postData()?.match(/query\s+(ParliamentBillsList|ParliamentBillStatusCounts)\b/u)?.[1]
      if (operation) duplicateReads.push(operation)
    })
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(shown(page, 'Proiect de Lege privind educația națională')).toBeVisible({ timeout: 15000 })
    expect(duplicateReads).toEqual([])

    await expect(stageTiles(page).getByRole('button', { name: /Toate/ })).toContainText('23.147')
    await expect(stageTiles(page).getByRole('button', { name: /Legi/ })).toContainText('11.621')
    // The list's capped total is not what the page counts with.
    await expect(page.getByText(/2 din 23\.147 de proiecte/)).toBeVisible()
    await expect(page.getByRole('table').getByText('fără dată publicată')).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/1 ian/)
  })

  test('typing auto-applies after the debounce, and the counts follow the search', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(shown(page, 'Proiect de Lege privind educația națională')).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole('button', { name: 'Caută' })).toHaveCount(0)

    await page.locator('#bills-q').fill('buget')

    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe('buget')
    await expect(shown(page, 'Proiect de Lege privind bugetul de stat pe anul 2027')).toBeVisible({ timeout: 15000 })
    await expect(stageTiles(page).getByRole('button', { name: /Toate/ })).toContainText('930')
  })

  test('a stage tile filters the list and writes today’s address value', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(shown(page, 'Proiect de Lege privind educația națională')).toBeVisible({ timeout: 15000 })

    await stageTiles(page).getByRole('button', { name: /Legi/ }).click()

    await expect.poll(() => new URL(page.url()).searchParams.get('billLocation')).toBe('promulgat')
    await expect(stageTiles(page).getByRole('button', { name: /Legi/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(shown(page, 'Proiect de Lege privind educația națională')).toHaveCount(0)
    await expect(page.getByRole('table').getByText('Lege 216/2026')).toBeVisible()
  })

  test('the filter sheet applies immediately and its chips are removable', async ({ page }) => {
    await page.goto(ROUTE)
    await waitForPageReady(page)
    await expect(shown(page, 'Proiect de Lege privind educația națională')).toBeVisible({ timeout: 15000 })

    await page.getByRole('button', { name: /^Filtre/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Guvern', exact: true }).click()

    await expect.poll(() => new URL(page.url()).searchParams.get('billType')).toBe('guvern')

    await page.keyboard.press('Escape')
    await expect(page.getByText('Inițiator: Guvern')).toBeVisible({ timeout: 15000 })

    await page.getByRole('button', { name: 'Scoate filtrul Guvern' }).click()
    await expect.poll(() => new URL(page.url()).searchParams.get('billType')).toBeNull()
  })

  test('an old address with filter keys still filters', async ({ page }) => {
    // The old address answers 301 to the list's own, its filter kept.
    await page.goto('/parlament?tab=proiecte&billType=guvern')
    await waitForPageReady(page)
    expect(new URL(page.url()).pathname).toBe(ROUTE)

    await expect(page.getByText('Inițiator: Guvern')).toBeVisible({ timeout: 15000 })
    await expect(shown(page, 'Proiect de Lege privind educația națională')).toBeVisible({ timeout: 15000 })

    // The four old "in procedure" values are one stage now.
    await page.goto(`${ROUTE}?billLocation=senat`)
    await waitForPageReady(page)
    await expect(stageTiles(page).getByRole('button', { name: /În lucru/ })).toHaveAttribute('aria-pressed', 'true')
    await page.screenshot({ path: 'tmp/shots/parliament-bills-search.png', fullPage: true })
  })
})
