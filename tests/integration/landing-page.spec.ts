/**
 * Landing Page Integration Tests
 *
 * Tests the landing page functionality including:
 * - Hero heading and entity search
 * - The institutions panel
 * - Shortcuts and the grouped surface index
 * - Footer navigation
 */

import { test, expect } from '../utils/ssr-api/test'
import { waitForHydration } from '../utils/test-helpers'
import { mockMapReads } from '../utils/map-mocks'

// The map's grouped-series read, answered from the dev API's recorded answers (TEST-001).
test.beforeEach(async ({ page }) => {
  await mockMapReads(page)
})

const HERO_HEADING = /pe înțeles|made clear/i
// The field is named by its placeholder.
const SEARCH_NAME = /primării, firme, legi|town halls, firms, laws/i
const LAW = /lege, justiție și alegeri|law, justice and elections/i

test('retires the experimental search URL and serves search on the landing page', async ({ page, mockApi }) => {
  const old = await page.request.get('/experimental/search?q=Ion+Roat%C4%83&redirectUrl=h', { maxRedirects: 0 })
  expect(old.status()).toBe(404)
  expect(old.headers().location).toBeUndefined()

  await mockApi.mockGraphQL('SearchEntities', 'shared/search-cluj')
  const landing = await page.goto('/?q=Ion+Roat%C4%83')
  expect(landing?.status()).toBe(200)
  await expect(page.getByRole('combobox', { name: SEARCH_NAME })).toHaveValue('Ion Roată')
})

test.describe('Landing Page', () => {
  test.beforeEach(async ({ page, mockApi }) => {
    await mockApi.mockGraphQL('SearchEntities', 'shared/search-cluj')
    await mockApi.mockGraphQL('GetEntityMetadata', 'entity-metadata')
    // The entity page's header reads the newest report in the browser (its freshness line).
    await mockApi.mockGraphQL('GetEntityReports', '../entity-exploration-flow/entity-reports')
    await page.goto('/')
    await expect(page.getByRole('heading', { name: HERO_HEADING, level: 1 })).toBeVisible({
      timeout: 10000,
    })
    // The page is server-rendered; the search only answers once hydrated.
    await waitForHydration(page)
  })

  test('displays hero heading and entity search', async ({ page }) => {
    await expect(page.getByRole('heading', { name: HERO_HEADING, level: 1 })).toBeVisible()
    await expect(page.getByRole('combobox', { name: SEARCH_NAME })).toBeVisible({ timeout: 5000 })
  })

  test('displays the entity panel with predefined entities', async ({ page }) => {
    const sibiu = page.getByRole('link', { name: /Municipiul Sibiu/ })
    await expect(sibiu).toBeVisible({ timeout: 5000 })
    await expect(sibiu).toHaveAttribute('href', /\/entities\/4270740/)

    await expect(page.getByRole('link', { name: /Municipiul București/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Municipiul Cluj-Napoca/ })).toBeVisible()
  })

  test('displays the shortcuts to the heaviest surfaces', async ({ page }) => {
    const shortcuts = page.getByRole('navigation', { name: /scurtături|shortcuts/i })
    await expect(shortcuts).toBeVisible({ timeout: 5000 })

    const links = shortcuts.getByRole('link')
    await expect(links).toHaveCount(3)
    await expect(links.nth(0)).toHaveAttribute('href', '/procurement')
    await expect(links.nth(1)).toHaveAttribute('href', '/national-budget')
    await expect(links.nth(2)).toHaveAttribute('href', '/legislation')
  })

  test('displays the grouped index of surfaces', async ({ page }) => {
    const groups: ReadonlyArray<readonly [RegExp, readonly string[]]> = [
      [/banii publici|public money/i, ['/national-budget', '/procurement', '/pnrr']],
      [/instituții și organizații|institutions and organi/i, ['/public-institutions', '/companies', '/public-enterprises', '/ngos']],
      [LAW, ['/legislation', '/justice', '/parlament', '/alegeri']],
      [/instrumente|tools/i, ['/map', '/charts', '/ins']],
    ]

    for (const [name, hrefs] of groups) {
      const region = page.getByRole('region', { name })
      await region.scrollIntoViewIfNeeded()
      await expect(region).toBeVisible({ timeout: 5000 })
      for (const href of hrefs) {
        await expect(region.locator(`a[href="${href}"]`)).toBeVisible()
      }
    }
  })

  test('links no area switched off in this build, and each of them answers 404', async ({ page }) => {
    // `src/config/feature-flags.ts`: public investments are not implemented yet.
    await expect(page.locator('a[href="/investitii-publice"]')).toHaveCount(0)
    for (const path of ['/investitii-publice', '/investitii-publice/cautare']) {
      expect((await page.request.get(path)).status(), path).toBe(404)
    }
  })

  test('links the elections front door, whose list of elections links each one', async ({ page }) => {
    expect((await page.request.get('/alegeri')).status()).toBe(200)
    const law = page.getByRole('region', { name: LAW })
    await law.scrollIntoViewIfNeeded()
    await law.locator('a[href="/alegeri"]').click()
    await expect(page).toHaveURL(/\/alegeri\/?$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/cum a votat\s*românia|how romania\s*voted/i)
    await expect(page.getByRole('heading', { name: /^(toate alegerile|all elections)$/i })).toBeVisible()
    await expect(page.getByTestId('alegeri-toate').locator('a[href*="european"][href*="2024"]').first()).toBeVisible()
  })

  test('keyword chips send the UAT filter before rendering results', async ({ page }) => {
    const searchInput = page.getByRole('combobox', { name: SEARCH_NAME })
    await searchInput.fill('primarii Cluj')
    const filteredRequest = page.waitForRequest(request => {
      if (request.method() !== 'POST' || !request.url().includes('graphql')) return false
      const body = request.postDataJSON() as { variables?: { q?: string; isUat?: boolean } }
      return body.variables?.q === 'Cluj' && body.variables.isUat === true
    })
    await page.getByRole('option', { name: /Primării/ }).click()
    await filteredRequest
    await expect(searchInput).toHaveValue('Cluj')
    const result = page.getByRole('option', { name: /MUNICIPIUL CLUJ-NAPOCA/i })
    await expect(result).toBeVisible()
    await expect(result).toHaveAttribute('href', /\/entities\/4305857/)
  })

  test('clicking a panel entity link navigates to entity page', async ({ page }) => {
    const entityLink = page.getByRole('link', { name: /Municipiul Cluj-Napoca/ })
    await expect(entityLink).toBeVisible({ timeout: 5000 })
    await entityLink.click()

    await page.waitForURL(/\/entities\/4305857/)
    expect(page.url()).toContain('/entities/4305857')
  })

  test('footer contains expected links', async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const footerNav = page.getByRole('navigation', { name: /navigare footer|footer navigation/i })
    await expect(footerNav).toBeVisible({ timeout: 5000 })

    await expect(
      footerNav.getByRole('link', { name: /confidențialitate|privacy/i }),
    ).toHaveAttribute('href', '/privacy')
    await expect(footerNav.getByRole('link', { name: /termeni|terms/i })).toHaveAttribute(
      'href',
      '/terms',
    )
    await expect(
      footerNav.getByRole('link', { name: /politica de cookie|cookie policy/i }),
    ).toHaveAttribute('href', '/cookie-policy')
    await expect(
      footerNav.getByRole('link', { name: /setări cookie|cookie settings/i }),
    ).toHaveAttribute('href', /^\/cookies\?redirect=/)
    await expect(footerNav.getByRole('link', { name: /github/i })).toHaveAttribute(
      'href',
      /github\.com/,
    )
    await expect(
      footerNav.getByRole('link', { name: /stare sistem|system status/i }),
    ).toHaveAttribute('href', /status\.transparenta\.eu/)
  })

  test('header logo links to home', async ({ page }) => {
    const logo = page.getByRole('link', { name: /Transparenta\.eu/i }).first()
    await expect(logo).toHaveAttribute('href', '/')
  })
})

/**
 * A phone's keyboard, as Chrome on Android raises it: the visual viewport shrinks and the layout viewport does not
 * (no window resize, `vh` unchanged), the browser's own scroll that keeps the focused field above the keyboard
 * cancels a smooth scroll in progress, then the visual viewport's `resize` is dispatched. An opaque block stands for
 * the keyboard, so whatever it covers is not reachable by `elementFromPoint` either.
 */
function emulatePhoneKeyboard() {
  let keyboard = 0
  const viewport = window.visualViewport
  if (!viewport) return
  const height = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')?.get
  Object.defineProperty(viewport, 'height', { configurable: true, get: () => (height?.call(viewport) ?? 0) - keyboard })
  ;(window as unknown as { openKeyboard: (px: number) => void }).openKeyboard = (px) => {
    keyboard = px
    const block = document.createElement('div')
    block.style.cssText = `position:fixed;inset:auto 0 0 0;height:${px}px;background:#333;z-index:2147483647`
    document.documentElement.append(block)
    window.scrollTo({ top: window.scrollY, behavior: 'instant' })
    const field = document.activeElement?.closest('[role="group"]')?.getBoundingClientRect()
    if (field && field.bottom > viewport.height) window.scrollBy({ top: field.bottom - viewport.height + 40, behavior: 'instant' })
    viewport.dispatchEvent(new Event('resize'))
  }
}

// The owner's phone (2 December 2026): ~315 px of page left above the keyboard and its suggestion strip.
const KEYBOARD_HEIGHT = 529

test.describe('Landing search on a phone with the keyboard open', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test.beforeEach(async ({ page, mockApi }) => {
    await mockApi.mockGraphQL('SearchEntities', '../shared/entity-search/results')
    await page.addInitScript(emulatePhoneKeyboard)
    await page.goto('/')
    await waitForHydration(page)
  })

  test('keeps the field at the top and three results readable and tappable above the keyboard', async ({ page }) => {
    const input = page.getByRole('combobox', { name: SEARCH_NAME })
    await input.tap()
    await page.evaluate((px) => (window as unknown as { openKeyboard: (px: number) => void }).openKeyboard(px), KEYBOARD_HEIGHT)
    await input.pressSequentially('dedeman', { delay: 30 })
    await expect(page.getByRole('option')).toHaveCount(4)

    await expect.poll(() => page.evaluate(() => {
      const viewport = window.visualViewport
      const field = document.querySelector('input[role="combobox"]')?.closest('[role="group"]')?.getBoundingClientRect()
      const panel = document.querySelector('[data-search-header]')?.parentElement
      if (!viewport || !field || !panel) return 'no field or panel'
      // The field at the top of what is visible, the panel under it: all the room above the keyboard is the panel's.
      if (field.top < viewport.offsetTop || field.top > viewport.offsetTop + 24) return `field not at the top: ${Math.round(field.top)}`
      if (panel.getAttribute('data-side') !== 'bottom') return `panel ${panel.getAttribute('data-side') ?? 'unplaced'} of the field`
      const bottom = Math.min(viewport.offsetTop + viewport.height, panel.getBoundingClientRect().bottom)
      const covered = [...panel.querySelectorAll('[role="option"]')].slice(0, 3).flatMap((option) => {
        const box = option.getBoundingClientRect()
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        const enabled = option.getAttribute('aria-disabled') !== 'true' && !option.hasAttribute('data-disabled')
        return enabled && box.bottom <= bottom && hit !== null && option.contains(hit) ? [] : [option.textContent?.slice(0, 20)]
      })
      return covered.length === 0 ? 'readable' : `covered, clipped or disabled: ${covered.join(', ')}`
    })).toBe('readable')
  })
})

/**
 * The site-wide search from the phone dock: the landing's own search in a dialog, so it must behave as the landing's
 * does with the keyboard up (owner, 2 December 2026). On the landing, where it sits beside the hero's field, so every
 * query is scoped to the dialog.
 */
test.describe('Dock search on a phone with the keyboard open', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test.beforeEach(async ({ page, mockApi }) => {
    await mockApi.mockGraphQL('SearchEntities', '../experimental-search-flow/results')
    await page.addInitScript(emulatePhoneKeyboard)
    await page.goto('/')
    await waitForHydration(page)
  })

  for (const steps of [[KEYBOARD_HEIGHT], [130, 260, 390, KEYBOARD_HEIGHT]]) {
    test(`opens focused and keeps three results tappable above a keyboard raised in ${steps.length} step(s)`, async ({ page }) => {
      await page.getByTestId('mobile-bottom-dock-search').tap()
      const dialog = page.getByRole('dialog')
      const input = dialog.getByRole('combobox', { name: SEARCH_NAME })
      await expect(input).toBeFocused()
      for (const px of steps) {
        await page.evaluate((height) => (window as unknown as { openKeyboard: (px: number) => void }).openKeyboard(height), px)
      }
      await input.pressSequentially('dedeman', { delay: 30 })
      await expect(dialog.getByRole('option')).toHaveCount(4)

      await expect.poll(() => page.evaluate(() => {
        const viewport = window.visualViewport
        const box = document.querySelector('[role="dialog"]')
        const field = box?.querySelector('input[role="combobox"]')?.closest('[role="group"]')?.getBoundingClientRect()
        const panel = box?.querySelector('[data-search-header]')?.parentElement
        if (!viewport || !field || !panel) return 'no field or panel in the dialog'
        if (field.top < viewport.offsetTop || field.top > viewport.offsetTop + 24) return `field not at the top: ${Math.round(field.top)}`
        const bottom = Math.min(viewport.offsetTop + viewport.height, panel.getBoundingClientRect().bottom)
        const covered = [...panel.querySelectorAll('[role="option"]')].slice(0, 3).flatMap((option) => {
          const row = option.getBoundingClientRect()
          const hit = document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2)
          const enabled = option.getAttribute('aria-disabled') !== 'true' && !option.hasAttribute('data-disabled')
          return enabled && row.bottom <= bottom && hit !== null && option.contains(hit) ? [] : [option.textContent?.slice(0, 20)]
        })
        const sideways = document.documentElement.scrollWidth > window.innerWidth ? ' and the page scrolls sideways' : ''
        return covered.length === 0 && !sideways ? 'readable' : `covered, clipped or disabled: ${covered.join(', ')}${sideways}`
      })).toBe('readable')
    })
  }
})
